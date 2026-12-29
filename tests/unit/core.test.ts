import test from 'node:test'
import assert from 'node:assert/strict'
import { adjust, applyFilter, detectQuad, findGutter, FULL, isConvex, rotate, splitQuad, squareToQuad, warp, type Img, type Pt, type Quad } from '../../src/lib/pixels.ts'
import { remap, type Frame, type Mark } from '../../src/lib/marks.ts'
import { okPassword } from '../../src/lib/text.ts'
import { matches, norm, safeFileName, snippet, titleFrom } from '../../src/lib/text.ts'

const make = (w: number, h: number, f: (x: number, y: number) => number): Img => { const data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { const v = f(i % w, (i / w) | 0); data.set([v, v, v, 255], i * 4) } return { data, width: w, height: h } }
const inside = (q: Quad, x: number, y: number) => q.every(([a, b], i) => { const [c, d] = q[(i + 1) % 4]; return (c - a) * (y - b) - (d - b) * (x - a) >= 0 })

test('বাঁকা কাগজের কোণ ২% এর মধ্যে মেলে', () => {
  const q: Quad = [[.2, .12], [.85, .2], [.78, .9], [.12, .8]]
  const got = detectQuad(make(200, 256, (x, y) => inside(q, x / 199, y / 255) ? (y % 12 < 2 && x % 3 ? 90 : 230) : 60))
  assert.ok(got); got.forEach((p, i) => assert.ok(Math.hypot(p[0] - q[i][0], p[1] - q[i][1]) < .02, `${i}: ${p}`))
})
test('সাদা টেবিল, ফাঁকা বা পুরো ছবি জুড়ে কাগজে null', () => {
  assert.equal(detectQuad(make(100, 100, () => 200)), null)
  assert.equal(detectQuad(make(100, 100, x => x > 50 ? 215 : 200)), null)
  assert.equal(detectQuad(make(100, 100, (x, y) => (x * 7 + y * 13) % 40 ? 240 : 20)), null)
})
test('warp: পুরো quad এ ছবি একই থাকে, কোণ ঠিক জায়গায় যায়', () => {
  const a = make(40, 30, (x, y) => x * 5 + y)
  const b = warp(a, FULL); assert.deepEqual([b.width, b.height], [40, 30])
  for (let i = 0; i < a.data.length; i++) assert.ok(Math.abs(a.data[i] - b.data[i]) <= 1)
  const c = warp(a, [[.25, .25], [.75, .25], [.75, .75], [.25, .75]]); assert.ok(Math.abs(c.data[0] - (9.75 * 5 + 7.25)) <= 1)
})
test('rotate: ৯০° তে উপরে-বাঁ যায় উপরে-ডানে, ৪ বারে আগের মতো', () => {
  const a = make(3, 2, (x, y) => y * 3 + x + 1), r = rotate(a, 90)
  assert.deepEqual([r.width, r.height, r.data[4]], [2, 3, 1])
  assert.deepEqual([...rotate(rotate(r, 90), 180).data], [...a.data])
})
test('ছায়ার ভেতরের লেখাও থাকে (magic, bw)', () => {
  const a = make(320, 320, (x, y) => { const s = 240 - x * .45; return y % 40 < 5 && x % 40 < 20 ? s * .35 : s })
  for (const f of ['magic', 'bw'] as const) { const o = applyFilter(a, f).data, at = (x: number, y: number) => o[(y * 320 + x) * 4]; for (const x of [50, 290]) { assert.ok(at(x, 60) > 225, f); assert.ok(at(x - x % 40 + 5, 82) < 110, f) } }
})
test('isConvex কাটাকাটি ধরে', () => { assert.ok(isConvex(FULL)); assert.ok(!isConvex([[0, 0], [1, 1], [1, 0], [0, 1]])) })
test('বাংলা খোঁজা: দুই রকম য়, যুক্তাক্ষর, একাধিক শব্দ', () => {
  assert.equal(norm('বিদ্যাল\u09DF'), norm('বিদ্যাল\u09AF\u09BC'))
  assert.ok(matches('বিদ্যাল\u09DF বন্ধ', 'রবিবার বিদ্যাল\u09AF\u09BC বন্ধ থাকবে')); assert.ok(matches('INVOICE', 'Invoice 12'))
  assert.ok(!matches('বিল', 'বালা দল')); assert.ok(matches('  ', 'x')); assert.match(snippet('রবিবার বিদ্যালয় বন্ধ', 'বন্ধ'), /বন্ধ/)
})
test('ফাইলের নাম নিরাপদ', () => { assert.equal(safeFileName('../a/b:c?'), 'a b c'); assert.equal(safeFileName('///'), 'document'); assert.equal(safeFileName('বিল ২৯ ডিসে, ১০:৩০'), 'বিল ২৯ ডিসে, ১০ ৩০') })
test('OCR লেখা থেকে নাম', () => {
  assert.equal(titleFrom('~~ |\n১২/১\n  বিদ্যুৎ বিল:\nনাম'), 'বিদ্যুৎ বিল'); assert.equal(titleFrom('|| .. //\n--'), '')
  const long = titleFrom('এতদ্বারা সকল শিক্ষার্থীকে জানানো যাচ্ছে যে আগামী রবিবার বন্ধ'); assert.ok(long.length <= 40 && long.startsWith('এতদ্বারা সকল') && !/\s$/.test(long))
})
test('দাগ কাগজের একই জায়গায় থাকে: ঘোরালে, নতুন করে কাটলে, আবার ফেরালে', () => {
  const a: Frame = { quad: [[.1, .1], [.9, .15], [.85, .9], [.12, .85]], rotation: 0, width: 800, height: 1100 }, b: Frame = { quad: [[.05, .02], [.95, .05], [.97, .95], [.03, .9]], rotation: 90, width: 1200, height: 900 }
  const at = (f: Frame, u: number, v: number): Pt => { let [x, y] = [u, v]; if (f.rotation === 90) [x, y] = [v, 1 - u]; const m = squareToQuad(f.quad), z = m[6] * x + m[7] * y + 1; return [(m[0] * x + m[1] * y + m[2]) / z, (m[3] * x + m[4] * y + m[5]) / z] }
  const marks: Mark[] = [{ t: 'hide', pts: [[.2, .2], [.6, .2], [.6, .3], [.2, .3]] }, { t: 'text', x: .5, y: .5, size: .04, rot: 0, text: 'ক', color: '#000' }]
  const n = remap(marks, a, b), h0 = marks[0] as any, h = n[0] as any
  h.pts.forEach((p: Pt, i: number) => { const s = at(a, h0.pts[i][0], h0.pts[i][1]), g = at(b, p[0], p[1]); assert.ok(Math.hypot(s[0] - g[0], s[1] - g[1]) < 1e-6) })
  assert.ok(Math.abs((n[1] as any).rot - 90) < 12)
  const back = remap(n, b, a); (back[0] as any).pts.forEach((p: Pt, i: number) => assert.ok(Math.hypot(p[0] - h0.pts[i][0], p[1] - h0.pts[i][1]) < 1e-6)); assert.ok(Math.abs((back[1] as any).size - .04) < .003)
})
test('বইয়ের ভাঁজ আর দুই ভাগ', () => {
  assert.ok(Math.abs(findGutter(make(200, 100, x => Math.abs(x - 92) < 4 ? 120 : 230)) - 92 / 199) < .02); assert.equal(findGutter(make(200, 100, () => 220)), .5)
  const [l, r] = splitQuad(FULL, .46); assert.deepEqual([l[1][0], r[0][0]].map(v => +v.toFixed(3)), [.46, .46]); assert.ok(isConvex(l) && isConvex(r))
})
test('উজ্জ্বলতা ও contrast', () => { const g = make(2, 1, x => x ? 200 : 60); assert.equal(adjust(g, 0, 0), g); assert.ok(adjust(g, 20, 0).data[0] > 60); const c = adjust(g, 0, 30).data; assert.ok(c[0] < 60 && c[4] > 200) })
test('PDF পাসওয়ার্ডের নিয়ম', () => { assert.ok(okPassword('ab12')); for (const s of ['abc', 'পাসওয়ার্ড', 'a b c d', '']) assert.ok(!okPassword(s)) })
