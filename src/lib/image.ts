import { drawMarks, drawStamp, prepare, type Mark } from './marks.ts'
import { adjust, applyFilter, detectQuad, findGutter, FULL, rotate, splitQuad, warp, type Filter, type Img, type Quad } from './pixels.ts'
export const MAX_SIDE = 2600

const canvasOf = (w: number, h: number) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  return { c, x: c.getContext('2d', { willReadFrequently: true })! }
}
export const toBlob = (c: HTMLCanvasElement, q = 0.9) => new Promise<Blob>((ok, no) => c.toBlob(b => (c.width = c.height = 0, b ? ok(b) : no(new Error('encode'))), 'image/jpeg', q))
const fromImg = (i: Img) => { const { c, x } = canvasOf(i.width, i.height); x.putImageData(new ImageData(i.data as Uint8ClampedArray<ArrayBuffer>, i.width, i.height), 0, 0); return c }

/** ছবি খোলে, EXIF অনুযায়ী সোজা করে, বড় হলে ছোট করে। */
export async function decode(blob: Blob, max = MAX_SIDE): Promise<Img> {
  const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' })
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k))
  const { c, x } = canvasOf(w, h); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'
  x.drawImage(bmp, 0, 0, w, h); bmp.close()
  const d = x.getImageData(0, 0, w, h); c.width = c.height = 0
  return d
}
/** কিনারার টেবিলের দাগ যেন না থাকে, তাই কোণগুলো ০.৮% ভেতরে টানা। */
export const findQuad = async (blob: Blob) => {
  const q = detectQuad(await decode(blob, 256)); if (!q) return null
  const cx = q.reduce((s, p) => s + p[0], 0) / 4, cy = q.reduce((s, p) => s + p[1], 0) / 4
  return q.map(([x, y]) => [x + (cx - x) * 0.016, y + (cy - y) * 0.016]) as Quad
}
export const encode = (i: Img, q?: number) => toBlob(fromImg(i), q)
export const scaleJpeg = async (b: Blob, max: number, q: number) => encode(await decode(b, max), q)

export interface Edit { quad: Quad; rotation: number; filter: Filter; bright?: number; contrast?: number }
export const look = (i: Img, e: Pick<Edit, 'filter' | 'bright' | 'contrast'>) => adjust(applyFilter(i, e.filter), e.bright ?? 0, e.contrast ?? 0)
export async function render(orig: Blob, e: Edit, max = 1e9, at?: (w: number, h: number) => Mark[]) {
  const img = rotate(look(warp(await decode(orig), e.quad, max), e), e.rotation), { width, height } = img, c = fromImg(img), marks = at?.(width, height) ?? []
  if (marks.length) { await prepare(marks); drawMarks(c.getContext('2d')!, marks, width, height) }
  return { blob: await toBlob(c), width, height }
}
export async function stampJpeg(b: Blob, text: string) {
  const c = fromImg(await decode(b, 1e9)); await prepare([{ t: 'text', x: 0, y: 0, size: 0, rot: 0, text, color: '' }])
  drawStamp(c.getContext('2d')!, text, c.width, c.height); return toBlob(c)
}
/** এক ছবিতে খোলা বই -> বাঁ ও ডান পাতার quad। */
export async function bookQuads(b: Blob) {
  const small = await decode(b, 512), q = (await findQuad(b)) ?? FULL
  return splitQuad(q, findGutter(warp(small, q)))
}
/** সাদা কাগজে করা সইয়ের ছবি থেকে শুধু কালিটুকু রাখে। */
export async function inkOnly(b: Blob) { const i = await decode(b, 900); return trimInk(i, true) }
export function trimInk(i: Img, fromPhoto = false): { src: string; ar: number } | null {
  const { width: w, height: h } = i, d = new Uint8ClampedArray(i.data), g = fromPhoto ? applyFilter(i, 'magic').data : null
  let x0 = w, y0 = h, x1 = -1, y1 = -1
  for (let p = 0; p < w * h; p++) {
    const k = p * 4; if (g) { const l = (g[k] * 77 + g[k + 1] * 150 + g[k + 2] * 29) >> 8; d[k + 3] = l > 205 ? 0 : Math.min(255, (205 - l) * 3) }
    if (d[k + 3] > 60) { const x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  }
  if (x1 - x0 < 8 || y1 - y0 < 4) return null
  const { c, x } = canvasOf(x1 - x0 + 1, y1 - y0 + 1); x.putImageData(new ImageData(d, w, h), -x0, -y0)
  const src = c.toDataURL('image/png'), ar = c.width / c.height; c.width = c.height = 0; return { src, ar }
}
/** ID ছবি আসল মাপে A4 এ, মাঝে কাটার জায়গা রেখে। */
export async function photoSheet(photo: Blob, wmm: number, hmm: number, copies: number) {
  const mm = 300 / 25.4, W = Math.round(210 * mm), H = Math.round(297 * mm), { c, x } = canvasOf(W, H), m = await createImageBitmap(photo), gap = 4, cols = Math.floor((210 - 16 + gap) / (wmm + gap)), rows = Math.floor((297 - 16 + gap) / (hmm + gap)), n = Math.min(copies, cols * rows)
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high'; x.strokeStyle = '#bbb'; x.lineWidth = 1
  for (let i = 0; i < n; i++) { const a = (8 + (i % cols) * (wmm + gap)) * mm, b = (8 + ((i / cols) | 0) * (hmm + gap)) * mm; x.drawImage(m, a, b, wmm * mm, hmm * mm); x.strokeRect(a, b, wmm * mm, hmm * mm) }
  m.close(); return toBlob(c, 0.94)
}

/** কার্ডের দুই পিঠ আসল মাপে (৮৫.৬×৫৪ মিমি) এক A4 পাতায়, 300dpi। */
export async function composeCard(front: Blob, back: Blob) {
  const mm = 300 / 25.4, W = Math.round(210 * mm), H = Math.round(297 * mm), { c, x } = canvasOf(W, H)
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.imageSmoothingQuality = 'high'
  for (const [i, b] of [front, back].entries()) {
    const m = await createImageBitmap(b), box = m.width >= m.height ? [85.6 * mm, 54 * mm] : [54 * mm, 85.6 * mm]
    const k = Math.min(box[0] / m.width, box[1] / m.height), w = m.width * k, h = m.height * k
    x.drawImage(m, (W - w) / 2, H * (i ? 0.66 : 0.34) - h / 2, w, h); m.close()
  }
  return toBlob(c, 0.92)
}
