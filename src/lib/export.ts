import { PDFDocument } from '@cantoo/pdf-lib'
import { strToU8, strFromU8, Zip, ZipPassThrough, unzip } from 'fflate'
import { db, getBlob, getPages, changed, type Doc, type Folder, type Page, type Sig } from './db.ts'
import { scaleJpeg, stampJpeg } from './image.ts'
import { safeFileName } from './text.ts'

export type PageSize = 'A4' | 'Letter' | 'Fit'
export type Quality = 'high' | 'medium' | 'low'
const SIZE = { A4: [595.28, 841.89], Letter: [612, 792] } as const
const Q = { high: null, medium: [1700, 0.75], low: [1150, 0.6] } as const
const pic = async (p: Page, q: Quality, stamp = '') => { let b = await getBlob(p.id, 'view'); if (!b) throw new Error('missing'); const k = Q[q]; if (k) b = await scaleJpeg(b, k[0], k[1]); return stamp ? stampJpeg(b, stamp) : b }
export interface PdfOpts { size: PageSize; q: Quality; stamp?: string; password?: string }

export async function makePdf(doc: Doc, { size, q, stamp, password }: PdfOpts) {
  const pdf = await PDFDocument.create(); pdf.setTitle(doc.title); pdf.setProducer('Khojpata'); pdf.setCreator('Khojpata')
  for (const p of await getPages(doc)) {
    const im = await pdf.embedJpg(await (await pic(p, q, stamp)).arrayBuffer()), land = im.width > im.height
    if (size === 'Fit') { const k = 595.28 / Math.min(im.width, im.height); pdf.addPage([im.width * k, im.height * k]).drawImage(im, { x: 0, y: 0, width: im.width * k, height: im.height * k }); continue }
    const [a, b] = SIZE[size], W = land ? b : a, H = land ? a : b, k = Math.min(W / im.width, H / im.height)
    pdf.addPage([W, H]).drawImage(im, { x: (W - im.width * k) / 2, y: (H - im.height * k) / 2, width: im.width * k, height: im.height * k })
  }
  if (password) pdf.encrypt({ userPassword: password, ownerPassword: password })
  return new File([await pdf.save() as BlobPart], safeFileName(doc.title) + '.pdf', { type: 'application/pdf' })
}
export async function makeJpgs(doc: Doc, q: Quality, stamp?: string) {
  const ps = await getPages(doc), name = safeFileName(doc.title)
  return Promise.all(ps.map(async (p, i) => new File([await pic(p, q, stamp)], ps.length > 1 ? `${name}-${i + 1}.jpg` : `${name}.jpg`, { type: 'image/jpeg' })))
}

export async function makeBackup(progress?: (n: number, total: number) => void) {
  const d = await db, docs = await d.getAll('docs'), folders = await d.getAll('folders'), pages = await d.getAll('pages'), sigs = await d.getAll('sigs'), parts: Uint8Array[] = []
  let fail: Error | null = null
  const zip = new Zip((e, c) => { if (e) fail = e; else parts.push(c) })
  const put = (n: string, b: Uint8Array) => { const f = new ZipPassThrough(n); zip.add(f); f.push(b, true) }
  put('data.json', strToU8(JSON.stringify({ app: 'khojpata', version: 1, docs, folders, pages, sigs })))
  for (const [i, p] of pages.entries()) {
    progress?.(i + 1, pages.length)
    for (const k of ['orig', 'view', 'thumb'] as const) { const b = await getBlob(p.id, k); if (b) put(`${p.id}/${k}.jpg`, new Uint8Array(await b.arrayBuffer())) }
  }
  zip.end(); if (fail) throw fail
  return new File(parts as BlobPart[], `khojpata-backup-${new Date().toLocaleDateString('sv')}.zip`, { type: 'application/zip' })
}

/** আগের ফাইল মোছে না; একই id থাকলে backup এরটা বসে। সব যাচাইয়ের পর এক transaction এ লেখা হয়। */
export async function restoreBackup(file: Blob) {
  const u8 = new Uint8Array(await file.arrayBuffer())
  const z = await new Promise<Record<string, Uint8Array>>((ok, no) => unzip(u8, (e, r) => e ? no(e) : ok(r)))
  if (!z['data.json']) throw new Error('format')
  const m = JSON.parse(strFromU8(z['data.json'])) as { app: string; version: number; docs: Doc[]; folders: Folder[]; pages: Page[]; sigs?: Sig[] }
  if (m.app !== 'khojpata' || m.version !== 1 || ![m.docs, m.folders, m.pages].every(Array.isArray)) throw new Error('format')
  const ids = new Set(m.pages.map(p => p.id))
  if (!m.docs.every(d => typeof d.id === 'string' && typeof d.title === 'string' && Array.isArray(d.tags) && d.pageIds.every(p => ids.has(p)))) throw new Error('format')
  if (!m.pages.every(p => (['orig', 'view', 'thumb'] as const).every(k => z[`${p.id}/${k}.jpg`]))) throw new Error('format')
  const tx = (await db).transaction(['docs', 'folders', 'pages', 'blobs', 'sigs'], 'readwrite')
  for (const s of m.sigs ?? []) tx.objectStore('sigs').put(s)
  for (const f of m.folders) tx.objectStore('folders').put(f)
  for (const d of m.docs) tx.objectStore('docs').put(d)
  for (const p of m.pages) { tx.objectStore('pages').put(p); for (const k of ['orig', 'view', 'thumb'] as const) tx.objectStore('blobs').put(new Blob([z[`${p.id}/${k}.jpg`] as BlobPart], { type: 'image/jpeg' }), `${p.id}/${k}`) }
  await tx.done; changed(); return m.docs.length
}
