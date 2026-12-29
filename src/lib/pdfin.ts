// PDF -> পাতার ছবি। শুধু দরকার হলে load হয়।
import { toBlob } from './image.ts'
export class NeedPassword extends Error { constructor(public wrong: boolean) { super('password') } }
export const MAX_PAGES = 200
export async function pdfToImages(file: Blob, password: string | undefined, onPage: (b: Blob, i: number, n: number) => Promise<void>) {
  const lib = await import('pdfjs-dist/legacy/build/pdf.mjs'), base = new URL('pdf/', document.baseURI).href
  lib.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs'
  const task = lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), password, cMapUrl: base + 'cmaps/', cMapPacked: true, standardFontDataUrl: base + 'standard_fonts/', wasmUrl: base + 'wasm/', isEvalSupported: false } as Parameters<typeof lib.getDocument>[0])
  try {
    const pdf = await task.promise.catch(e => { throw e?.name === 'PasswordException' ? new NeedPassword(password !== undefined) : e }), n = Math.min(pdf.numPages, MAX_PAGES)
    for (let i = 1; i <= n; i++) {
      const pg = await pdf.getPage(i), v1 = pg.getViewport({ scale: 1 }), viewport = pg.getViewport({ scale: Math.min(4, 2300 / Math.max(v1.width, v1.height)) })
      const c = document.createElement('canvas'); c.width = Math.round(viewport.width); c.height = Math.round(viewport.height)
      await pg.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport, background: '#fff' } as Parameters<typeof pg.render>[0]).promise
      pg.cleanup(); await onPage(await toBlob(c, 0.92), i, n)
    }
    return { total: pdf.numPages, done: n }
  } finally { await task.destroy() }
}
