// পাতার ওপরের দাগ, লেখা, সই, ঢাকনা। মান পাতার মাপের অনুপাতে (0..1), তাই ছোট-বড় সব ছবিতে একই জায়গায় বসে।
import { quadToSquare, squareToQuad, type Pt, type Quad } from './pixels.ts'
export type Mark =
  | { t: 'pen'; pts: Pt[]; color: string; size: number; hl?: boolean }
  | { t: 'hide'; pts: Pt[] }
  | { t: 'text'; x: number; y: number; size: number; rot: number; text: string; color: string }
  | { t: 'img'; x: number; y: number; w: number; rot: number; ar: number; src: string }
export type Placed = Extract<Mark, { x: number }>

const apply = (m: number[], [u, v]: Pt): Pt => { const z = m[6] * u + m[7] * v + 1; return [(m[0] * u + m[1] * v + m[2]) / z, (m[3] * u + m[4] * v + m[5]) / z] }
const turn = ([x, y]: Pt, deg: number): Pt => { const t = ((deg / 90) % 4 + 4) % 4; return t === 1 ? [1 - y, x] : t === 2 ? [1 - x, 1 - y] : t === 3 ? [y, 1 - x] : [x, y] }

export interface Frame { quad: Quad; rotation: number; width: number; height: number }
/** পাতা নতুন করে কাটলে বা ঘোরালে দাগগুলো কাগজের একই জায়গায় থাকে। ঢাকনা সরে গেলে গোপন তথ্য বেরিয়ে যেত। */
export function remap(marks: Mark[], a: Frame, b: Frame): Mark[] {
  const fwd = squareToQuad(a.quad), inv = quadToSquare(b.quad)
  const f = (p: Pt) => turn(apply(inv, apply(fwd, turn(p, -a.rotation))), b.rotation)
  return marks.map(m => {
    if (m.t === 'pen') { const p = m.pts[0], q = f(p), r = f([p[0] + m.size, p[1]]); return { ...m, pts: m.pts.map(f), size: Math.hypot(r[0] - q[0], (r[1] - q[1]) * b.height / b.width) } }
    if (m.t === 'hide') return { ...m, pts: m.pts.map(f) }
    const len = m.t === 'img' ? m.w : m.size, r = m.rot * Math.PI / 180, c = f([m.x, m.y]), e = f([m.x + len * Math.cos(r), m.y + len * Math.sin(r) * a.width / a.height])
    const dx = e[0] - c[0], dy = (e[1] - c[1]) * b.height / b.width, L = Math.hypot(dx, dy), rot = Math.atan2(dy, dx) * 180 / Math.PI
    return m.t === 'img' ? { ...m, x: c[0], y: c[1], w: L, rot } : { ...m, x: c[0], y: c[1], size: L, rot }
  })
}

const FONT = '"Noto Sans Bengali", "Noto Sans", sans-serif'
const cache = new Map<string, HTMLImageElement>()
export async function prepare(marks: Mark[]) {
  if (marks.some(m => m.t === 'text')) await document.fonts.load(`600 20px ${FONT}`, 'কA')
  await Promise.all(marks.map(async m => { if (m.t === 'img' && !cache.has(m.src)) { const i = new Image(); i.src = m.src; await i.decode(); cache.set(m.src, i) } }))
}
/** লেখা বা সইয়ের চওড়া ও উঁচু, পিক্সেলে। */
export function extent(x: CanvasRenderingContext2D, m: Placed, W: number): [number, number] {
  if (m.t === 'img') return [m.w * W, m.w * W / m.ar]
  const s = m.size * W; x.font = `600 ${s}px ${FONT}`
  const lines = m.text.split('\n'); return [Math.max(...lines.map(l => x.measureText(l).width)), lines.length * s * 1.45]
}
/** আগে prepare() ডাকতে হবে। */
export function drawMarks(x: CanvasRenderingContext2D, marks: Mark[], W: number, H: number) {
  for (const m of marks) {
    x.save()
    if (m.t === 'pen') {
      x.strokeStyle = m.color; x.lineWidth = m.size * W; x.lineCap = x.lineJoin = 'round'; if (m.hl) { x.globalAlpha = 0.4; x.globalCompositeOperation = 'multiply' }
      x.beginPath(); const p = m.pts.map(([a, b]) => [a * W, b * H]); x.moveTo(p[0][0], p[0][1])
      if (p.length === 1) x.lineTo(p[0][0] + 0.1, p[0][1])
      for (let i = 1; i < p.length; i++) { const n = p[i + 1]; n ? x.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + n[0]) / 2, (p[i][1] + n[1]) / 2) : x.lineTo(p[i][0], p[i][1]) }
      x.stroke()
    } else if (m.t === 'hide') { x.fillStyle = '#000'; x.beginPath(); m.pts.forEach(([a, b], i) => i ? x.lineTo(a * W, b * H) : x.moveTo(a * W, b * H)); x.closePath(); x.fill() }
    else {
      x.translate(m.x * W, m.y * H); x.rotate(m.rot * Math.PI / 180); const [w, h] = extent(x, m, W)
      if (m.t === 'img') { const i = cache.get(m.src); if (i) x.drawImage(i, -w / 2, -h / 2, w, h) }
      else { const l = m.text.split('\n'), lh = h / l.length; x.fillStyle = m.color; x.textAlign = 'center'; x.textBaseline = 'middle'; l.forEach((s, i) => x.fillText(s, 0, -h / 2 + lh * (i + 0.5))) }
    }
    x.restore()
  }
}
/** শেয়ারের কপির ওপর কোনাকুনি লেখা, যেন মুছে অন্য কাজে লাগানো কঠিন হয়। */
export function drawStamp(x: CanvasRenderingContext2D, text: string, W: number, H: number) {
  let s = Math.max(W, H) / 38; x.save(); x.font = `600 ${s}px ${FONT}`
  const step = x.measureText(text).width + s * 3, D = Math.hypot(W, H); x.translate(W / 2, H / 2); x.rotate(-Math.PI / 6); x.textBaseline = 'middle'; x.lineWidth = s / 9
  for (let j = 0, y = -D / 2; y < D / 2; y += s * 5, j++) for (let i = -D / 2 - (j % 2) * step / 2; i < D / 2; i += step) { x.strokeStyle = 'rgba(255,255,255,.45)'; x.strokeText(text, i, y); x.fillStyle = 'rgba(150,20,20,.38)'; x.fillText(text, i, y) }
  x.restore()
}

export const shift = (m: Mark, dx: number, dy: number): Mark => 'pts' in m ? { ...m, pts: m.pts.map(([a, b]): Pt => [a + dx, b + dy]) } : { ...m, x: m.x + dx, y: m.y + dy }
export const centre = (m: Mark): Pt => 'pts' in m ? [m.pts.reduce((s, p) => s + p[0], 0) / m.pts.length, m.pts.reduce((s, p) => s + p[1], 0) / m.pts.length] : [m.x, m.y]
export const zoom = (m: Mark, k: number): Mark => {
  if ('pts' in m) { const [x, y] = centre(m); return { ...m, pts: m.pts.map(([a, b]): Pt => [x + (a - x) * k, y + (b - y) * k]) } }
  return m.t === 'img' ? { ...m, w: Math.min(1.5, Math.max(0.04, m.w * k)) } : { ...m, size: Math.min(0.4, Math.max(0.01, m.size * k)) }
}
export const spin = (m: Mark, deg: number): Mark => 'pts' in m ? m : { ...m, rot: m.rot + deg }
