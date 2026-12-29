import { applyFilter, detectQuad, rotate, warp, type Filter, type Img, type Quad } from './pixels.ts'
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

export interface Edit { quad: Quad; rotation: number; filter: Filter }
export async function render(orig: Blob, e: Edit, max = 1e9) {
  const img = rotate(applyFilter(warp(await decode(orig), e.quad, max), e.filter), e.rotation)
  return { blob: await encode(img), width: img.width, height: img.height }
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
