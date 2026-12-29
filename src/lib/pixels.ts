// ছবির হিসাব। DOM লাগে না, তাই Node এ test করা যায়।
export type Pt = [number, number]
export type Quad = [Pt, Pt, Pt, Pt] // উপরে-বাঁ, উপরে-ডান, নিচে-ডান, নিচে-বাঁ; মান 0..1
export type Filter = 'original' | 'lighten' | 'magic' | 'bw' | 'gray'
export interface Img { data: Uint8ClampedArray; width: number; height: number }
export const FULL: Quad = [[0, 0], [1, 0], [1, 1], [0, 1]]

const lumOf = ({ data, width, height }: Img) => {
  const g = new Uint8Array(width * height)
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8
  return g
}

/** ছোট ছবিতে (≈256px) উজ্জ্বল কাগজের চার কোণ খোঁজে। নিশ্চিত না হলে null। */
export function detectQuad(img: Img): Quad | null {
  const { width: w, height: h } = img, n = w * h, g = lumOf(img)
  const hist = new Array(256).fill(0); let sum = 0
  for (const v of g) { hist[v]++; sum += v }
  let wb = 0, sb = 0, best = 0, th = 128
  for (let t = 0; t < 256; t++) {
    wb += hist[t]; if (!wb || wb === n) continue
    sb += t * hist[t]
    const d = sb / wb - (sum - sb) / (n - wb), v = wb * (n - wb) * d * d
    if (v > best) { best = v; th = t }
  }
  let lo = 0, hi = 0, cl = 0, ch = 0
  for (const v of g) v > th ? (hi += v, ch++) : (lo += v, cl++)
  if (!cl || !ch || hi / ch - lo / cl < 35) return null // কাগজ আর পেছনের রং প্রায় এক
  const seen = new Uint8Array(n), stack = new Int32Array(n); let big: Quad | null = null, area = 0
  for (let s = 0; s < n; s++) {
    if (seen[s] || g[s] <= th) continue
    let top = 0, a = 0; stack[top++] = s; seen[s] = 1
    let tl = 1e9, tr = -1e9, br = -1e9, bl = 1e9, q: number[] = [s, s, s, s]
    while (top) {
      const p = stack[--top], x = p % w, y = (p / w) | 0; a++
      if (x + y < tl) { tl = x + y; q[0] = p }
      if (x - y > tr) { tr = x - y; q[1] = p }
      if (x + y > br) { br = x + y; q[2] = p }
      if (x - y < bl) { bl = x - y; q[3] = p }
      if (x && !seen[p - 1] && g[p - 1] > th) { seen[p - 1] = 1; stack[top++] = p - 1 }
      if (x < w - 1 && !seen[p + 1] && g[p + 1] > th) { seen[p + 1] = 1; stack[top++] = p + 1 }
      if (y && !seen[p - w] && g[p - w] > th) { seen[p - w] = 1; stack[top++] = p - w }
      if (y < h - 1 && !seen[p + w] && g[p + w] > th) { seen[p + w] = 1; stack[top++] = p + w }
    }
    if (a > area) { area = a; big = q.map(p => [(p % w) / (w - 1), ((p / w) | 0) / (h - 1)]) as Quad }
  }
  if (!big || !isConvex(big)) return null
  const qa = quadArea(big), fill = area / n / qa // লেখার কালো অংশ বাদ যায়, তাই fill ১ এর কম
  return qa < 0.12 || qa > 0.97 || fill < 0.6 || fill > 1.12 ? null : big
}

export const quadArea = (q: Quad) => Math.abs(q.reduce((s, [x, y], i) => { const [a, b] = q[(i + 1) % 4]; return s + x * b - a * y }, 0)) / 2
export const isConvex = (q: Quad) => {
  const c = q.map((p, i) => { const a = q[(i + 1) % 4], b = q[(i + 2) % 4]; return (a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0]) })
  return c.every(v => v > 1e-4)
}

/** একক বর্গ -> চতুর্ভুজ projective transform (Heckbert)। */
export function squareToQuad([p0, p1, p2, p3]: Quad) {
  const sx = p0[0] - p1[0] + p2[0] - p3[0], sy = p0[1] - p1[1] + p2[1] - p3[1]
  const dx1 = p1[0] - p2[0], dx2 = p3[0] - p2[0], dy1 = p1[1] - p2[1], dy2 = p3[1] - p2[1]
  const d = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / d, h = (dx1 * sy - sx * dy1) / d
  return [p1[0] - p0[0] + g * p1[0], p3[0] - p0[0] + h * p3[0], p0[0], p1[1] - p0[1] + g * p1[1], p3[1] - p0[1] + h * p3[1], p0[1], g, h]
}

/** উল্টো দিক: চতুর্ভুজ -> একক বর্গ। */
export function quadToSquare(q: Quad) {
  const [a, b, c, d, e, f, g, h] = squareToQuad(q)
  const m = [e - f * h, c * h - b, b * f - c * e, f * g - d, a - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d]
  return m.slice(0, 8).map(v => v / m[8])
}

/** খোলা বইয়ের ভাঁজ: মাঝামাঝি সবচেয়ে কালো দাগ। স্পষ্ট না হলে ঠিক মাঝখান। */
export function findGutter(img: Img) {
  const { width: w, height: h } = img, g = lumOf(img), col = new Float32Array(w)
  for (let x = 0; x < w; x++) { let s = 0; for (let y = 0; y < h; y++) s += g[y * w + x]; col[x] = s / h }
  const a = Math.floor(w * 0.4), b = Math.ceil(w * 0.6); let at = w >> 1, avg = 0
  for (let x = a; x < b; x++) { avg += col[x] / (b - a); if (col[x] < col[at]) at = x }
  return col[at] < avg - 12 ? at / (w - 1) : 0.5
}
export function splitQuad(q: Quad, u: number): [Quad, Quad] {
  const m = squareToQuad(q), at = (v: number): Pt => { const z = m[6] * u + m[7] * v + 1; return [(m[0] * u + m[1] * v + m[2]) / z, (m[3] * u + m[4] * v + m[5]) / z] }
  const t = at(0), b = at(1); return [[q[0], t, b, q[3]], [t, q[1], q[2], b]]
}

/** উজ্জ্বলতা ও contrast, দুটোই -50..50। */
export function adjust(img: Img, bright: number, contrast: number): Img {
  if (!bright && !contrast) return img
  const k = contrast >= 0 ? 1 + contrast / 25 : 1 + contrast / 70, lut = new Uint8ClampedArray(256), out = new Uint8ClampedArray(img.data.length), s = img.data
  for (let i = 0; i < 256; i++) lut[i] = (i - 128) * k + 128 + bright * 1.6
  for (let i = 0; i < s.length; i += 4) { out[i] = lut[s[i]]; out[i + 1] = lut[s[i + 1]]; out[i + 2] = lut[s[i + 2]]; out[i + 3] = 255 }
  return { data: out, width: img.width, height: img.height }
}

export function warp(src: Img, quad: Quad, maxSide = 1e9): Img {
  const W = src.width, H = src.height, px = quad.map(([x, y]) => [x * (W - 1), y * (H - 1)]) as Quad
  const len = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])
  let w = Math.max(len(px[0], px[1]), len(px[3], px[2])) + 1, h = Math.max(len(px[0], px[3]), len(px[1], px[2])) + 1
  const k = Math.min(1, maxSide / Math.max(w, h)); w = Math.max(1, Math.round(w * k)); h = Math.max(1, Math.round(h * k))
  const m = squareToQuad(px), out = new Uint8ClampedArray(w * h * 4), s = src.data
  for (let y = 0, o = 0; y < h; y++) {
    const v = h > 1 ? y / (h - 1) : 0
    for (let x = 0; x < w; x++, o += 4) {
      const u = w > 1 ? x / (w - 1) : 0, z = m[6] * u + m[7] * v + 1
      const fx = Math.min(W - 1, Math.max(0, (m[0] * u + m[1] * v + m[2]) / z)), fy = Math.min(H - 1, Math.max(0, (m[3] * u + m[4] * v + m[5]) / z))
      const x0 = fx | 0, y0 = fy | 0, ax = fx - x0, ay = fy - y0
      const i = (y0 * W + x0) * 4, r = x0 < W - 1 ? 4 : 0, d = y0 < H - 1 ? W * 4 : 0
      for (let c = 0; c < 3; c++) out[o + c] = (s[i + c] * (1 - ax) + s[i + r + c] * ax) * (1 - ay) + (s[i + d + c] * (1 - ax) + s[i + d + r + c] * ax) * ay
      out[o + 3] = 255
    }
  }
  return { data: out, width: w, height: h }
}

export function rotate(img: Img, deg: number): Img {
  const t = ((deg / 90) % 4 + 4) % 4; if (!t) return img
  const { width: w, height: h } = img, W = t % 2 ? h : w, H = t % 2 ? w : h
  const a = new Uint32Array(img.data.buffer, img.data.byteOffset, w * h), out = new Uint8ClampedArray(w * h * 4), b = new Uint32Array(out.buffer)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = t === 1 ? h - 1 - y : t === 2 ? w - 1 - x : y, Y = t === 1 ? x : t === 2 ? h - 1 - y : w - 1 - x
    b[Y * W + X] = a[y * w + x]
  }
  return { data: out, width: W, height: H }
}

/** চারপাশের গড় উজ্জ্বলতা (integral image)। ছায়া দূর করতে লাগে। */
function localMean(g: Uint8Array, w: number, h: number, r: number) {
  const I = new Float64Array((w + 1) * (h + 1)), out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row } }
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1)
      out[y * w + x] = (I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0))
    }
  }
  return out
}

export function applyFilter(img: Img, f: Filter): Img {
  if (f === 'original') return img
  const { width: w, height: h } = img, s = img.data, out = new Uint8ClampedArray(s.length), g = lumOf(img)
  const mean = f === 'magic' || f === 'bw' ? localMean(g, w, h, Math.max(8, Math.round(Math.max(w, h) / 32))) : null
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    out[j + 3] = 255
    if (f === 'gray') out[j] = out[j + 1] = out[j + 2] = g[i]
    else if (f === 'lighten') for (let c = 0; c < 3; c++) out[j + c] = 255 * Math.pow(s[j + c] / 255, 0.65)
    else if (f === 'bw') out[j] = out[j + 1] = out[j + 2] = g[i] < mean![i] * 0.86 ? 0 : 255
    else { const k = 235 / Math.max(40, mean![i]); for (let c = 0; c < 3; c++) out[j + c] = (s[j + c] * k - 128) * 1.35 + 150 }
  }
  return { data: out, width: w, height: h }
}
