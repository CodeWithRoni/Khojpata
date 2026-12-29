import test from 'node:test'
import assert from 'node:assert/strict'
import { applyFilter, detectQuad, FULL, isConvex, rotate, warp, type Img, type Quad } from '../../src/lib/pixels.ts'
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
