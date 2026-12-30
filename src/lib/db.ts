import { openDB, type DBSchema } from 'idb'
import { FULL, type Quad, type Filter } from './pixels.ts'
import { findQuad, render, scaleJpeg, type Edit } from './image.ts'
import { remap, type Mark } from './marks.ts'

export interface Folder { id: string; name: string; createdAt: number }
export interface Doc { id: string; title: string; folderId: string | null; tags: string[]; pageIds: string[]; createdAt: number; updatedAt: number; deletedAt: number | null; autoTitle?: boolean }
export type OcrState = 'off' | 'pending' | 'running' | 'done' | 'failed'
export interface Page extends Edit { id: string; docId: string; width: number; height: number; needsCheck: boolean; text: string; ocr: OcrState; edited: boolean; rev: number; marks?: Mark[] }
export interface Sig { id: string; src: string; ar: number; createdAt: number }
export type Kind = 'orig' | 'view' | 'thumb'
interface Schema extends DBSchema {
  folders: { key: string; value: Folder }
  docs: { key: string; value: Doc }
  pages: { key: string; value: Page; indexes: { docId: string } }
  blobs: { key: string; value: Blob }
  sigs: { key: string; value: Sig }
}
const STORES = ['folders', 'docs', 'pages', 'blobs'] as const
export const db = openDB<Schema>('khojpata', 2, {
  upgrade(d, old) {
    if (old < 2) d.createObjectStore('sigs', { keyPath: 'id' })
    if (old) return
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

export interface AddOpts { crop: boolean; ocr: boolean; filter?: Filter; quads?: (b: Blob) => Promise<Quad[]> }
async function buildPage(docId: string, orig: Blob, o: AddOpts, fixed?: Quad) {
  const quad: Quad | null = fixed ?? (o.crop ? await findQuad(orig) : FULL)
  const edit: Edit = { quad: quad ?? FULL, rotation: 0, filter: o.filter ?? 'original' }
  const r = await render(orig, edit), thumb = await scaleJpeg(r.blob, 480, 0.78)
  const page: Page = { ...edit, id: uid(), docId, width: r.width, height: r.height, needsCheck: !quad, text: '', ocr: o.ocr ? 'pending' : 'off', edited: false, rev: 0 }
  return { page, blobs: { orig, view: r.blob, thumb } }
}

/** একটা ছবি নষ্ট হলে বাকিগুলো থেমে যায় না; কয়টা বাদ গেল জানায়। */
export async function addPages(target: string | { title: string; folderId: string | null; autoTitle?: boolean }, images: Blob[], o: AddOpts, progress?: (n: number) => void) {
  const isNew = typeof target !== 'string', docId = isNew ? uid() : target
  let failed = 0, added = 0
  for (const [i, img] of images.entries()) {
    progress?.(i + 1)
    let built
    try { built = o.quads ? await Promise.all((await o.quads(img)).map(q => buildPage(docId, img, o, q))) : [await buildPage(docId, img, o)] } catch { failed++; continue }
    const tx = (await db).transaction(['docs', 'pages', 'blobs'], 'readwrite'), docs = tx.objectStore('docs'), now = Date.now()
    const doc: Doc | undefined = await docs.get(docId) ?? (isNew ? { id: docId, title: target.title, folderId: target.folderId, autoTitle: target.autoTitle, tags: [], pageIds: [], createdAt: now, updatedAt: now, deletedAt: null } : undefined)
    if (!doc) { tx.abort(); await tx.done.catch(() => {}); break } // মাঝপথে document মুছে গেছে
    doc.updatedAt = now
    for (const b of built) {
      doc.pageIds.push(b.page.id); tx.objectStore('pages').put(b.page)
      for (const k of ['orig', 'view', 'thumb'] as const) tx.objectStore('blobs').put(b.blobs[k], `${b.page.id}/${k}`)
    }
    docs.put(doc)
    await tx.done; added++; changed()
  }
  return { docId: added || !isNew ? docId : null, added, failed }
}

type PagePatch = Partial<Edit> & { marks?: Mark[] }
/** marks না দিলে আগের দাগগুলো নতুন কাটা/ঘোরানোর সাথে মিলিয়ে সরে। newOrig = পাতা আবার তোলা। */
export async function editPage(id: string, patch: PagePatch | ((p: Page) => PagePatch), ocrOn: boolean, newOrig?: Blob) {
  const cur = await getPage(id), orig = newOrig ?? await getBlob(id, 'orig'); if (!cur || !orig) throw new Error('missing')
  const e = typeof patch === 'function' ? patch(cur) : patch, next = { ...cur, ...e }
  let marks: Mark[] = []
  const r = await render(orig, next, undefined, (width, height) => marks = e.marks ?? remap(cur.marks ?? [], cur, { quad: next.quad, rotation: next.rotation, width, height })), thumb = await scaleJpeg(r.blob, 480, 0.78)
  const tx = (await db).transaction(['docs', 'pages', 'blobs'], 'readwrite'), p = await tx.objectStore('pages').get(id)
  if (!p) { await tx.done; return }
  Object.assign(p, e, { marks, width: r.width, height: r.height, needsCheck: false, rev: p.rev + 1 })
  if (!p.edited) p.ocr = ocrOn ? 'pending' : p.ocr === 'off' ? 'off' : 'pending'
  if (newOrig) { tx.objectStore('blobs').put(newOrig, `${id}/orig`); Object.assign(p, { edited: false, text: '', ocr: ocrOn ? 'pending' : 'off' }) }
  tx.objectStore('pages').put(p); tx.objectStore('blobs').put(r.blob, `${id}/view`); tx.objectStore('blobs').put(thumb, `${id}/thumb`)
  const d = await tx.objectStore('docs').get(p.docId); if (d) tx.objectStore('docs').put({ ...d, updatedAt: Date.now() })
  await tx.done; changed()
}

export async function editAll(ids: string[], f: (p: Page) => PagePatch, ocrOn: boolean, progress?: (n: number) => void) {
  for (const [i, id] of ids.entries()) { progress?.(i + 1); await editPage(id, f, ocrOn) }
}
export async function replacePage(id: string, img: Blob, crop: boolean, ocrOn: boolean) {
  const quad = crop ? await findQuad(img) : FULL
  await editPage(id, { quad: quad ?? FULL, rotation: 0, marks: [], bright: 0, contrast: 0 }, ocrOn, img)
  if (!quad) await patchPage(id, () => ({ needsCheck: true }))
}
/** বাছাই করা পাতা কপি করে নতুন কাগজ; আসলটা যেমন ছিল থাকে। */
export async function copyPages(pageIds: string[], title: string, folderId: string | null) {
  const now = Date.now(), doc: Doc = { id: uid(), title, folderId, tags: [], pageIds: [], createdAt: now, updatedAt: now, deletedAt: null }
  const tx = (await db).transaction(['docs', 'pages', 'blobs'], 'readwrite'), blobs = tx.objectStore('blobs')
  for (const pid of pageIds) {
    const p = await tx.objectStore('pages').get(pid); if (!p) continue
    const id = uid(); doc.pageIds.push(id); tx.objectStore('pages').put({ ...p, id, docId: doc.id })
    for (const k of ['orig', 'view', 'thumb']) { const b = await blobs.get(`${pid}/${k}`); if (b) blobs.put(b, `${id}/${k}`) }
  }
  if (doc.pageIds.length) tx.objectStore('docs').put(doc)
  await tx.done; changed(); return doc.id
}
export const listSigs = async () => (await (await db).getAll('sigs')).sort((a, b) => b.createdAt - a.createdAt)
export const addSig = async (s: { src: string; ar: number }) => { const v = { ...s, id: uid(), createdAt: Date.now() }; await (await db).put('sigs', v); changed(); return v }
export const deleteSig = async (id: string) => { await (await db).delete('sigs', id); changed() }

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

/** অন্তত একটা পাতা থাকতেই হবে। */
export async function deletePages(docId: string, ids: string[]) {
  const tx = (await db).transaction(['docs', 'pages', 'blobs'], 'readwrite'), d = await tx.objectStore('docs').get(docId), left = d?.pageIds.filter(p => !ids.includes(p)) ?? []
  if (d && left.length) {
    tx.objectStore('docs').put({ ...d, pageIds: left, updatedAt: Date.now() })
    for (const i of ids) { tx.objectStore('pages').delete(i); for (const k of ['orig', 'view', 'thumb']) tx.objectStore('blobs').delete(`${i}/${k}`) }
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
