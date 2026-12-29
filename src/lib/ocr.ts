import { createWorker, type Worker } from 'tesseract.js'
import { allPages, getBlob, getDoc, getPage, onChange, patchDoc, patchPage } from './db.ts'
import { titleFrom } from './text.ts'
import { settings } from './settings.ts'

let worker: Worker | null = null, lang = '', busy = false
const base = new URL('ocr/', document.baseURI).href
async function engine(l: string) {
  if (worker && lang === l) return worker
  await worker?.terminate(); worker = null
  worker = await createWorker(l.split('+'), 1, { workerPath: base + 'worker.min.js', corePath: base.slice(0, -1), langPath: base.slice(0, -1), gzip: false, cacheMethod: 'none', workerBlobURL: false })
  lang = l; return worker
}

/** একবারে একটা পাতা। কাজের মাঝে পাতা বা লেখা বদলালে পুরোনো ফল ফেলে দেয়। */
async function pump() {
  if (busy) return
  busy = true
  try {
    for (;;) {
      const p = (await allPages()).find(p => p.ocr === 'pending'); if (!p) break
      const l = settings.value.ocrLang
      await patchPage(p.id, c => c.ocr === 'pending' ? { ocr: 'running' } : null)
      try {
        const img = await getBlob(p.id, 'view'); if (!img) throw new Error('missing')
        const { data } = await (await engine(l)).recognize(img)
        await patchPage(p.id, c => c.edited ? { ocr: 'done' } : c.rev !== p.rev ? { ocr: 'pending' } : c.ocr === 'running' ? { text: data.text.normalize('NFC').replace(/\n{3,}/g, '\n\n').trim(), ocr: 'done' } : null)
        const d = await getDoc(p.docId), name = titleFrom((await getPage(p.id))?.text ?? '')
        if (name && d?.autoTitle && d.pageIds[0] === p.id) await patchDoc(d.id, c => c.autoTitle ? { title: name, autoTitle: false } : {}, false)
      } catch { await patchPage(p.id, () => ({ ocr: 'failed' })); await worker?.terminate().catch(() => {}); worker = null }
    }
  } finally { busy = false }
  if (worker) { const w = worker; setTimeout(() => { if (!busy && worker === w) { worker = null; w.terminate() } }, 30000) } // memory ছাড়ে
}
export async function startOcr() {
  for (const p of await allPages()) if (p.ocr === 'running') await patchPage(p.id, () => ({ ocr: 'pending' })) // আগেরবার মাঝপথে বন্ধ হয়েছিল
  onChange(() => void pump()); void pump()
}
export const requestOcr = async (id: string) => { if (await getPage(id)) await patchPage(id, () => ({ ocr: 'pending', edited: false })) }
