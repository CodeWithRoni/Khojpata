import { openDB, type DBSchema } from 'idb'
import { FULL, type Quad, type Filter } from './pixels.ts'
import { findQuad, render, scaleJpeg, type Edit } from './image.ts'

export interface Folder { id: string; name: string; createdAt: number }
export interface Doc { id: string; title: string; folderId: string | null; tags: string[]; pageIds: string[]; createdAt: number; updatedAt: number; deletedAt: number | null; autoTitle?: boolean }
export type OcrState = 'off' | 'pending' | 'running' | 'done' | 'failed'
export interface Page extends Edit { id: string; docId: string; width: number; height: number; needsCheck: boolean; text: string; ocr: OcrState; edited: boolean; rev: number }
export type Kind = 'orig' | 'view' | 'thumb'
interface Schema extends DBSchema {
  folders: { key: string; value: Folder }
  docs: { key: string; value: Doc }
  pages: { key: string; value: Page; indexes: { docId: string } }
  blobs: { key: string; value: Blob }
}
const STORES = ['folders', 'docs', 'pages', 'blobs'] as const
export const db = openDB<Schema>('khojpata', 1, {
  upgrade(d) {
    d.createObjectStore('folders', { keyPath: 'id' }); d.createObjectStore('docs', { keyPath: 'id' })
    d.createObjectStore('pages', { keyPath: 'id' }).createIndex('docId', 'docId'); d.createObjectStore('blobs')
  },
})
const uid = () => crypto.randomUUID()
export const DAY = 864e5

const bus = new EventTarget(), other = new BroadcastChannel('khojpata')
other.onmessage = () => bus.dispatchEvent(new Event('change'))
export const changed = () => { bus.dispatchEvent(new Event('change')); other.postMessage(1) }
export const onChange = (f: () => void) => { bus.addEventListener('change', f); return () => bus.removeEventListener('change', f) }

export const listDocs = async () => (await (await db).getAll('docs'))
export const getDoc = async (id: string) => (await db).get('docs', id)
export const getPage = async (id: string) => (await db).get('pages', id)
export const allPages = async () => (await db).getAll('pages')
export const getPages = async (d: Doc) => (await Promise.all(d.pageIds.map(getPage))).filter(Boolean) as Page[]
export const getBlob = async (id: string, k: Kind) => (await db).get('blobs', `${id}/${k}`)
export const listFolders = async () => (await (await db).getAll('folders')).sort((a, b) => a.name.localeCompare(b.name, 'bn'))

async function buildPage(docId: string, orig: Blob, o: { crop: boolean; ocr: boolean; filter?: Filter }) {
  let quad: Quad | null = o.crop ? await findQuad(orig) : FULL
  const edit: Edit = { quad: quad ?? FULL, rotation: 0, filter: o.filter ?? 'original' }
  const r = await render(orig, edit), thumb = await scaleJpeg(r.blob, 360, 0.75)
  const page: Page = { ...edit, id: uid(), docId, width: r.width, height: r.height, needsCheck: !quad, text: '', ocr: o.ocr ? 'pending' : 'off', edited: false, rev: 0 }
  return { page, blobs: { orig, view: r.blob, thumb } }
}

/** একটা ছবি নষ্ট হলে বাকিগুলো থেমে যায় না; কয়টা বাদ গেল জানায়। */
export async function addPages(target: string | { title: string; folderId: string | null; autoTitle?: boolean }, images: Blob[], o: { crop: boolean; ocr: boolean; filter?: Filter }, progress?: (n: number) => void) {
  const isNew = typeof target !== 'string', docId = isNew ? uid() : target
  let failed = 0, added = 0
  for (const [i, img] of images.entries()) {
    progress?.(i + 1)
    let b
    try { b = await buildPage(docId, img, o) } catch { failed++; continue }
    const tx = (await db).transaction(['docs', 'pages', 'blobs'], 'readwrite'), docs = tx.objectStore('docs'), now = Date.now()
    const doc: Doc | undefined = await docs.get(docId) ?? (isNew ? { id: docId, title: target.title, folderId: target.folderId, autoTitle: target.autoTitle, tags: [], pageIds: [], createdAt: now, updatedAt: now, deletedAt: null } : undefined)
    if (!doc) { tx.abort(); await tx.done.catch(() => {}); break } // মাঝপথে document মুছে গেছে
    doc.pageIds.push(b.page.id); doc.updatedAt = now
    docs.put(doc); tx.objectStore('pages').put(b.page)
    for (const k of ['orig', 'view', 'thumb'] as const) tx.objectStore('blobs').put(b.blobs[k], `${b.page.id}/${k}`)
    await tx.done; added++; changed()
  }
  return { docId: added || !isNew ? docId : null, added, failed }
}

export async function editPage(id: string, e: Edit, ocrOn: boolean) {
  const orig = await getBlob(id, 'orig'); if (!orig) throw new Error('missing')
  const r = await render(orig, e), thumb = await scaleJpeg(r.blob, 360, 0.75)
  const tx = (await db).transaction(['docs', 'pages', 'blobs'], 'readwrite'), p = await tx.objectStore('pages').get(id)
  if (!p) { await tx.done; return }
  Object.assign(p, e, { width: r.width, height: r.height, needsCheck: false, rev: p.rev + 1 })
  if (!p.edited) p.ocr = ocrOn ? 'pending' : p.ocr === 'off' ? 'off' : 'pending'
  tx.objectStore('pages').put(p); tx.objectStore('blobs').put(r.blob, `${id}/view`); tx.objectStore('blobs').put(thumb, `${id}/thumb`)
  const d = await tx.objectStore('docs').get(p.docId); if (d) tx.objectStore('docs').put({ ...d, updatedAt: Date.now() })
  await tx.done; changed()
}

export async function patchPage(id: string, f: (p: Page) => Partial<Page> | null) {
  const tx = (await db).transaction('pages', 'readwrite'), p = await tx.store.get(id), n = p && f(p)
  if (p && n) tx.store.put({ ...p, ...n })
  await tx.done; if (n) changed()
}
export async function patchDoc(id: string, f: (d: Doc) => Partial<Doc>, touch = true) {
  const tx = (await db).transaction('docs', 'readwrite'), d = await tx.store.get(id)
  if (d) tx.store.put({ ...d, ...f(d), ...(touch ? { updatedAt: Date.now() } : {}) })
  await tx.done; changed()
}
export const trash = (ids: string[]) => Promise.all(ids.map(i => patchDoc(i, () => ({ deletedAt: Date.now() }), false)))
export const restore = (ids: string[]) => Promise.all(ids.map(i => patchDoc(i, () => ({ deletedAt: null }), false)))

export async function purge(ids: string[]) {
  const tx = (await db).transaction(['docs', 'pages', 'blobs'], 'readwrite')
  for (const id of ids) {
    for (const p of await tx.objectStore('pages').index('docId').getAllKeys(id)) {
      tx.objectStore('pages').delete(p); for (const k of ['orig', 'view', 'thumb']) tx.objectStore('blobs').delete(`${p}/${k}`)
    }
    tx.objectStore('docs').delete(id)
  }
  await tx.done; changed()
}
export const purgeOld = async (now = Date.now()) => {
  const old = (await listDocs()).filter(d => d.deletedAt && now - d.deletedAt > 30 * DAY).map(d => d.id); if (old.length) await purge(old)
}

export async function deletePage(docId: string, pageId: string) {
  const tx = (await db).transaction(['docs', 'pages', 'blobs'], 'readwrite'), d = await tx.objectStore('docs').get(docId)
  if (d && d.pageIds.length > 1) {
    tx.objectStore('docs').put({ ...d, pageIds: d.pageIds.filter(p => p !== pageId), updatedAt: Date.now() })
    tx.objectStore('pages').delete(pageId); for (const k of ['orig', 'view', 'thumb']) tx.objectStore('blobs').delete(`${pageId}/${k}`)
  }
  await tx.done; changed()
}

/** বাকি document এর পাতা প্রথমটার শেষে যায়। */
export async function merge([first, ...rest]: string[]) {
  const tx = (await db).transaction(['docs', 'pages'], 'readwrite'), docs = tx.objectStore('docs'), pages = tx.objectStore('pages'), a = await docs.get(first)
  if (a) {
    for (const id of rest) {
      const b = await docs.get(id); if (!b) continue
      for (const p of b.pageIds) { const v = await pages.get(p); if (v) pages.put({ ...v, docId: first }) }
      a.pageIds.push(...b.pageIds); a.tags = [...new Set([...a.tags, ...b.tags])]; docs.delete(id)
    }
    docs.put({ ...a, updatedAt: Date.now() })
  }
  await tx.done; changed()
}

export const addFolder = async (name: string) => { const f = { id: uid(), name, createdAt: Date.now() }; await (await db).put('folders', f); changed(); return f }
export const renameFolder = async (f: Folder, name: string) => { await (await db).put('folders', { ...f, name }); changed() }
export async function deleteFolder(id: string) { // ভেতরের document থেকে যায়
  const tx = (await db).transaction(['folders', 'docs'], 'readwrite'); tx.objectStore('folders').delete(id)
  for (const d of await tx.objectStore('docs').getAll()) if (d.folderId === id) tx.objectStore('docs').put({ ...d, folderId: null })
  await tx.done; changed()
}
export { STORES }
