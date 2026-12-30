import { readFileSync } from 'node:fs'
import { PDFDocument } from '@cantoo/pdf-lib'
import { test, expect, photo, add, axe, shot } from './helpers.ts'
const btn = (p: any, name: string | RegExp, exact = true) => p.getByRole('button', { name, exact })
const dlg = (p: any, name: string) => p.getByRole('dialog').getByRole('button', { name, exact: true })
const noOcr = (page: any) => page.addInitScript(() => { if (!localStorage.settings) localStorage.settings = JSON.stringify({ autoOcr: false }) })
const openText = async (page: any) => { await btn(page, 'পাতা ১').click(); await btn(page, 'লেখা').click() }
const pdfOf = async (page: any) => { await btn(page, 'শেয়ার').click(); await expect(page.getByText(/^তৈরি:/)).toBeVisible(); const d = page.waitForEvent('download'); await btn(page, 'নামিয়ে রাখুন').click(); const f = await d; return { name: f.suggestedFilename(), pdf: await PDFDocument.load(readFileSync(await f.path())) } }

test('F01-H1/F05-H1/F07-H1 কাগজ তোলা, কাটা, OCR, খোঁজা', async ({ page }) => {
  await page.goto('/'); await expect(page.getByText('এখনো কোনো কাগজ নেই')).toBeVisible(); await axe(page); await shot(page, 'S01-empty')
  const f = await photo(page, 'বিদ্যুৎ বিল\nগ্রাহকের নাম: রহিম উদ্দিন\nমোট টাকা: ১২৫০\nপরিশোধের শেষ তারিখ')
  await page.getByTestId('camera').setInputFiles(f); await expect(page).toHaveURL(/#\/d\//)
  await expect(page.getByRole('listitem')).toHaveCount(1); await expect(page.getByText('কিনারা দেখুন')).toHaveCount(0)
  await axe(page); await shot(page, 'S04')
  await openText(page); const ta = page.getByRole('textbox', { name: 'লেখা' })
  await expect(ta).toBeVisible({ timeout: 60000 }); expect(await ta.inputValue()).toContain('গ্রাহকের নাম'); expect(await ta.inputValue()).toContain('রহিম উদ্দিন')
  await axe(page); await shot(page, 'S08'); await btn(page, 'ফিরে যান').click(); await expect(page.getByRole('heading', { level: 1 })).toContainText('বিদ্যুৎ বিল'); await openText(page); await expect(ta).toBeVisible()
  await ta.fill('আমার বদলানো লেখা'); await btn(page, 'সেভ করুন').click(); await expect(btn(page, 'সেভ করুন')).toBeDisabled()
  await page.reload(); await expect(ta).toHaveValue('আমার বদলানো লেখা')
  await page.goto('/#/'); await page.getByRole('searchbox').fill('বদলানো'); await expect(page.locator('button.doc')).toHaveCount(1); await expect(page.locator('button.doc em')).toContainText('বদলানো'); await shot(page, 'S07')
  await page.getByRole('searchbox').fill('নেইএমন'); await expect(page.getByText('“নেইএমন” পাওয়া যায়নি')).toBeVisible()
})
test('F02 একাধিক ছবি, নষ্ট ছবি, সাদা পেছন', async ({ page }) => {
  await noOcr(page); await page.goto('/')
  await add(page, [await photo(page, 'এক'), { name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') }, await photo(page, 'দুই', { flat: true })])
  await expect(page.locator('.pages li')).toHaveCount(2); await expect(page.getByText('১টি ছবি খোলা যায়নি')).toBeVisible(); await expect(page.getByText('কিনারা দেখুন')).toHaveCount(1)
  await page.goto('/#/'); await page.getByTestId('gallery').setInputFiles({ name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('bad') })
  await expect(page.getByText('১টি ছবি খোলা যায়নি')).toBeVisible(); await expect(page.locator('button.doc')).toHaveCount(1)
})
test('F03 filter, ঘোরানো, কিনারা, সাজানো, পাতা মোছা', async ({ page }) => {
  await noOcr(page); await page.goto('/'); await add(page, [await photo(page, 'প্রথম'), await photo(page, 'দ্বিতীয়', { w: 700, h: 500 })])
  const src = () => page.locator('.sheetpic img').first(), ratio = () => src().evaluate((i: HTMLImageElement) => i.naturalWidth / i.naturalHeight)
  await expect(src()).toBeVisible(); expect(await ratio()).toBeLessThan(1)
  await btn(page, 'পাতা ১').click(); await axe(page); await shot(page, 'S04-page'); await btn(page, 'কাটুন, রং').click(); await expect(page.locator('.fchip img')).toHaveCount(5); await btn(page, 'সাদাকালো').click(); await btn(page, 'ঘোরান').click(); await page.getByLabel('স্পষ্টতা').fill('20'); await expect(page.locator('.stage>img')).toBeVisible(); await axe(page); await shot(page, 'S03-look')
  await btn(page, 'কিনারা').click(); const h = btn(page, /কোণ ১/, false); await expect(h).toBeVisible(); await shot(page, 'S03-crop'); await axe(page)
  const b0 = (await h.boundingBox())!; await page.mouse.move(b0.x + 24, b0.y + 24); await page.mouse.down(); await page.mouse.move(b0.x + 54, b0.y + 54, { steps: 4 }); await page.mouse.up()
  const b1 = (await h.boundingBox())!; expect(b1.x - b0.x).toBeGreaterThan(20); await h.focus(); await page.keyboard.press('ArrowRight'); await expect.poll(async () => (await h.boundingBox())!.x).toBeGreaterThan(b1.x)
  await btn(page, 'সেভ করুন').click(); await expect(page).toHaveURL(/\/p\/[\w-]+$/); const one = () => page.locator('.one img').evaluate((i: HTMLImageElement) => i.naturalWidth / i.naturalHeight); await expect.poll(one).toBeGreaterThan(1)
  await btn(page, 'পরের পাতা').click(); await expect(page.getByRole('heading', { level: 1 })).toHaveText('পাতা ২'); await btn(page, 'ঘোরান').click(); await expect.poll(one).toBeLessThan(1)
  await btn(page, 'আবার তুলুন').click(); await page.getByTestId('camera').setInputFiles(await photo(page, 'নতুন', { w: 760, h: 300 })); await expect.poll(one).toBeGreaterThan(1.8)
})
test('F04 PDF আর JPG, watermark নেই, নাম নিরাপদ', async ({ page }) => {
  await noOcr(page); await page.goto('/'); await add(page, [await photo(page, 'ক'), await photo(page, 'খ', { w: 760, h: 420 })])
  await btn(page, /নাম বদলান/, false).click(); await page.getByLabel('কাগজের নাম', { exact: true }).fill('জমি/দলিল: ১'); await btn(page, 'সেভ করুন').click(); await expect(page.getByRole('heading', { level: 1 })).toContainText('জমি/দলিল: ১')
  const { name, pdf } = await pdfOf(page); await shot(page, 'S09'); await axe(page)
  expect(name).toBe('জমি দলিল ১.pdf'); expect(pdf.getPageCount()).toBe(2); expect(pdf.getTitle()).toBe('জমি/দলিল: ১')
  expect(pdf.getPages().map(p => Math.round(p.getWidth()))).toEqual([595, 842])
  await page.getByRole('radio', { name: 'JPG' }).check(); const d = page.waitForEvent('download'); await btn(page, 'নামিয়ে রাখুন').click(); expect((await d).suggestedFilename()).toBe('জমি দলিল ১.zip')
})
test('F06 আইডি কার্ড এক A4 এ', async ({ page }) => {
  await noOcr(page); await page.goto('/#/card'); const mk = btn(page, 'এক পাতায় বসান'); await expect(mk).toBeDisabled()
  const file = page.getByTestId('card-file'); await btn(page, 'ছবি থেকে').first().click(); await file.setInputFiles(await photo(page, 'সামনে', { w: 760, h: 480 })); await expect(page.locator('.slot img')).toHaveCount(1); await expect(mk).toBeDisabled()
  await btn(page, 'ছবি থেকে').last().click(); await file.setInputFiles(await photo(page, 'পেছনে', { w: 760, h: 480 })); await expect(page.locator('.slot img')).toHaveCount(2); await axe(page); await shot(page, 'S11')
  await mk.click(); await expect(page).toHaveURL(/#\/d\//); const { pdf } = await pdfOf(page); expect(pdf.getPageCount()).toBe(1); await page.keyboard.press('Escape'); await shot(page, 'S11-result')
})
test('ফোল্ডার, সরানো, ট্যাগ, জোড়া, ট্র্যাশ', async ({ page }) => {
  await noOcr(page); await page.goto('/')
  for (const n of ['ক', 'খ', 'গ']) { await add(page, [await photo(page, n)]); if (n === 'ক') { await btn(page, 'ট্যাগ').click(); await page.getByLabel('নতুন ট্যাগ').fill('জরুরি'); await btn(page, 'যোগ করুন').click(); await expect(btn(page, '“জরুরি” ট্যাগ বাদ দিন')).toBeVisible(); await btn(page, 'বন্ধ করুন').click() } await page.goto('/#/'); await expect(page.getByRole('searchbox')).toBeVisible() }
  const docs = page.locator('button.doc'); await expect(docs).toHaveCount(3); await shot(page, 'S01')
  await btn(page, 'জরুরি').click(); await expect(docs).toHaveCount(1); await btn(page, 'জরুরি').click()
  await btn(page, 'নতুন ফোল্ডার').click(); await page.getByLabel('ফোল্ডারের নাম').fill('বাসা'); await btn(page, 'তৈরি করুন').click()
  await btn(page, 'বাছাই করুন').click(); await docs.first().click(); await btn(page, 'সরান').click(); await page.locator('.menu').getByRole('button', { name: 'বাসা' }).click(); await expect(docs).toHaveCount(2)
  await btn(page, 'বাছাই করুন').click(); await docs.nth(0).click(); await docs.nth(1).click(); await btn(page, 'জোড়া দিন').click(); await dlg(page, 'জোড়া দিন').click(); await expect(docs).toHaveCount(1); await expect(docs).toContainText('২ পাতা')
  await page.locator('.folders button').first().click(); await expect(docs).toHaveCount(1); await shot(page, 'S06')
  await docs.click({ delay: 700 }); await expect(page.getByText('১টি বাছাই করা')).toBeVisible(); await btn(page, 'মুছুন').click(); await expect(page.getByText('ফোল্ডারটা খালি')).toBeVisible(); await btn(page, 'ফেরত আনুন').click(); await expect(docs).toHaveCount(1)
  await btn(page, 'আরও').click(); await btn(page, 'ফোল্ডার মুছুন').click(); await dlg(page, 'মুছুন').click(); await expect(docs).toHaveCount(2)
  await docs.first().click(); await btn(page, 'মুছুন').click(); await expect(docs).toHaveCount(1); await page.goto('/#/trash'); await expect(page.getByText('৩০ দিন বাকি')).toBeVisible(); await axe(page); await shot(page, 'S14')
  await btn(page, 'চিরতরে মুছুন').click(); await dlg(page, 'চিরতরে মুছুন').click(); await expect(page.getByText('ট্র্যাশ খালি')).toBeVisible()
  const left = await page.evaluate(() => new Promise(ok => { const r = indexedDB.open('khojpata'); r.onsuccess = () => { const s = r.result.transaction(['pages', 'blobs']); const p = s.objectStore('pages').count(), b = s.objectStore('blobs').count(); s.oncomplete = () => ok([p.result, b.result]) } })) as number[]
  expect(left[1]).toBe(left[0] * 3)
})
test('F10 ব্যাকআপ আর ফেরত, নষ্ট ফাইলে কিছু বদলায় না', async ({ page, browser }) => {
  await noOcr(page); await page.goto('/'); await add(page, [await photo(page, 'এক'), await photo(page, 'দুই')]); await page.goto('/#/settings'); await axe(page); await shot(page, 'S13')
  const d = page.waitForEvent('download'); await btn(page, 'ব্যাকআপ বানান').click(); const f = await d; expect(f.suggestedFilename()).toMatch(/^khojpata-backup-\d{4}-\d\d-\d\d\.zip$/); const buffer = readFileSync(await f.path())
  const c = await browser.newContext({ viewport: { width: 390, height: 844 } }), p = await c.newPage(); await noOcr(p); await p.goto('http://localhost:4173/#/settings')
  await p.getByTestId('restore').setInputFiles({ name: 'b.zip', mimeType: 'application/zip', buffer: buffer.subarray(0, buffer.length / 2) }); await expect(p.getByText('এটা ঠিক ব্যাকআপ ফাইল নয়')).toBeVisible()
  await p.getByTestId('restore').setInputFiles({ name: 'b.zip', mimeType: 'application/zip', buffer }); await expect(p.getByText('১টি কাগজ ফেরত এসেছে')).toBeVisible()
  await p.goto('http://localhost:4173/#/'); await p.locator('button.doc').click(); await expect(p.locator('.sheetpic img')).toHaveCount(2); await c.close()
})
test('English, dark, বড় লেখা, লম্বা নাম, ভুল link', async ({ page }) => {
  await page.addInitScript(() => { localStorage.settings = JSON.stringify({ autoOcr: false, lang: 'en', theme: 'dark' }) }); await page.goto('/'); await add(page, [await photo(page, 'A')])
  await btn(page, /Rename/, false).click(); await page.getByLabel('Paper name', { exact: true }).fill('W'.repeat(60) + ' দীর্ঘনামেরকাগজ'.repeat(4)); await btn(page, 'Save').click(); await axe(page); await page.goto('/#/'); await expect(page.locator('button.doc')).toHaveCount(1); await axe(page); await shot(page, 'S01-dark')
  for (const [w, fs] of [[320, 100], [390, 200], [1440, 100]]) for (const r of ['/#/', '/#/settings', '/#/card']) { await page.setViewportSize({ width: w, height: 800 }); await page.goto(r); await page.evaluate(f => { document.documentElement.style.fontSize = f + '%' }, fs); await page.waitForTimeout(80); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${r} ${w}px ${fs}%`).toBeLessThanOrEqual(0) }
  await page.goto('/#/d/nope'); await expect(page.getByText('Paper not found')).toBeVisible()
})
test('OCR চলার মাঝে reload করলে আবার শুরু হয়', async ({ page }) => {
  await page.goto('/'); await add(page, [await photo(page, 'রহিম উদ্দিন\nমোট টাকা')]); await page.reload(); await openText(page); await expect(page.getByRole('textbox', { name: 'লেখা' })).toHaveValue(/টাকা/, { timeout: 60000 })
})
test('নিজে দেওয়া নাম OCR বদলায় না; ১০ কাগজে ব্যাকআপের কথা', async ({ page }) => {
  await noOcr(page); await page.goto('/'); const f = await photo(page, 'বিদ্যুৎ বিল\nমোট টাকা')
  await add(page, [f]); await btn(page, /নাম বদলান/, false).click(); await page.getByLabel('কাগজের নাম', { exact: true }).fill('আমার নাম'); await btn(page, 'সেভ করুন').click()
  await openText(page); await btn(page, 'লেখা পড়ুন').click(); await expect(page.getByRole('textbox', { name: 'লেখা' })).toBeVisible({ timeout: 60000 }); await btn(page, 'ফিরে যান').click(); await expect(page.getByRole('heading', { level: 1 })).toContainText('আমার নাম')
  await page.goto('/#/'); await expect(btn(page, 'ব্যাকআপ নিন')).toHaveCount(0)
  for (let i = 0; i < 9; i++) { await add(page, [f]); await page.goto('/#/'); await expect(page.locator('button.doc')).toHaveCount(i + 2) }
  await expect(btn(page, 'ব্যাকআপ নিন')).toBeVisible(); await axe(page); await btn(page, 'পরে').click(); await expect(btn(page, 'ব্যাকআপ নিন')).toHaveCount(0); await page.reload(); await expect(page.locator('button.doc')).toHaveCount(10); await expect(btn(page, 'ব্যাকআপ নিন')).toHaveCount(0)
  await page.goto('/#/privacy'); await expect(page.getByText('Google Play services')).toBeVisible(); await axe(page)
})
