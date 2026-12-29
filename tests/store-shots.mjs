// Store ও landing এর ছবি: আসল app, বানানো নমুনা কাগজ। চালাতে: npm run build && npx vite preview --port 4173 &  তারপর node tests/store-shots.mjs
import { chromium } from '@playwright/test'
import { readFileSync, mkdirSync } from 'node:fs'
const b = await chromium.launch({ executablePath: process.env.CHROME }), c = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, locale: 'bn-BD', timezoneId: 'Asia/Dhaka' }), p = await c.newPage(), out = 'store/screens'; mkdirSync(out, { recursive: true })
const f = w => readFileSync(`node_modules/@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-${w}-normal.woff2`).toString('base64')
const css = `<style>@font-face{font-family:B;font-weight:400;src:url(data:font/woff2;base64,${f(400)})}@font-face{font-family:B;font-weight:700;src:url(data:font/woff2;base64,${f(700)})}body{margin:0;height:1200px;display:grid;place-items:center;background:linear-gradient(120deg,#5b4636,#33271f)}div{box-sizing:border-box;width:680px;height:940px;padding:56px;background:linear-gradient(100deg,#fff,#d9d4ca);font:26px/1.75 B;transform:perspective(1600px) rotateX(10deg) rotateZ(-3deg)}h1{font-size:40px;margin:0 0 20px}table{width:100%;border-collapse:collapse}td{border-bottom:2px solid #555;padding:8px 0}td:last-child{text-align:right}</style>`
const docs = [
 '<h1>মাসিক বাজারের তালিকা</h1><table><tr><td>চাল ১০ কেজি<td>৭৫০<tr><td>ডাল ২ কেজি<td>২৬০<tr><td>তেল ৫ লিটার<td>৮৫০<tr><td>আলু ৫ কেজি<td>১৫০</table><p>মোট: ২০১০ টাকা',
 '<h1>স্কুলের নোটিশ</h1><p>আগামী রবিবার থেকে বার্ষিক পরীক্ষা শুরু হবে। সকল শিক্ষার্থীকে সকাল নয়টার মধ্যে উপস্থিত থাকতে হবে।<p>পরীক্ষার ফি জমা দেওয়ার শেষ দিন বৃহস্পতিবার।<p>প্রধান শিক্ষক',
 '<h1>বাসা ভাড়ার রসিদ</h1><p>ভাড়াটিয়া: নমুনা নাম<br>মাস: ডিসেম্বর<br>ভাড়া: ১২০০০ টাকা<br>গ্যাস বিল: ১০৮০ টাকা<br>বিদ্যুৎ বিল: ১৪৫০ টাকা<p>সব টাকা বুঝে পেলাম।<p>বাড়িওয়ালার স্বাক্ষর',
]
await p.goto('http://localhost:4173/')
for (const d of docs) {
  const q = await c.newPage(); await q.setViewportSize({ width: 900, height: 1200 }); await q.setContent(css + `<div>${d}</div>`); await q.evaluate(() => document.fonts.ready); const buffer = await q.screenshot(); await q.close()
  await p.getByTestId('gallery').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer }); await p.waitForURL(/#\/d\//); await p.waitForFunction(() => !/ডিসে/.test(document.querySelector('h1').textContent), null, { timeout: 60000 }); await p.waitForTimeout(400)
  if (d === docs[2]) {
    await p.screenshot({ path: `${out}/3-document.png` })
    await p.getByRole('button', { name: /ঠিক করুন/ }).click(); await p.getByRole('button', { name: 'কিনারা', exact: true }).click(); await p.locator('.handle').first().waitFor(); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/2-edges.png` }); await p.goBack(); await p.locator('.sheetpic img').waitFor()
    await p.getByRole('button', { name: /লেখা$/ }).click(); await p.locator('textarea').waitFor(); await p.waitForTimeout(300); await p.screenshot({ path: `${out}/4-text.png` }); await p.goBack()
    await p.getByRole('button', { name: 'শেয়ার', exact: true }).click(); await p.getByText(/^তৈরি:/).waitFor(); await p.screenshot({ path: `${out}/5-share.png` }); await p.keyboard.press('Escape')
  }
  await p.goto('http://localhost:4173/#/'); await p.getByRole('searchbox').waitFor()
}
await p.waitForTimeout(500); await p.screenshot({ path: `${out}/6-home.png` })
await p.getByRole('searchbox').fill('বিদ্যুৎ বিল'); await p.waitForTimeout(400); await p.evaluate(() => document.activeElement.blur()); await p.screenshot({ path: `${out}/1-search.png` }); await b.close()
