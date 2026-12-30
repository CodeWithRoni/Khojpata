import { test, expect, photo, add } from './helpers.ts'
const btn = (p: any, name: string | RegExp, exact = true) => p.getByRole('button', { name, exact })
test.use({ contextOptions: { reducedMotion: 'no-preference' }, hasTouch: true })
test.beforeEach(({ page }) => page.addInitScript(() => {
  localStorage.settings = JSON.stringify({ autoOcr: false }); const w = window as any; w.navs = []; const f = document.startViewTransition?.bind(document)
  if (f) document.startViewTransition = ((cb: any) => { const v = f(cb); const kind = document.documentElement.dataset.nav; v.ready.then(() => w.navs.push([kind, document.getAnimations().some(a => (a.effect as any)?.pseudoElement === '::view-transition-group(paper)')]), () => w.navs.push([kind, 'skipped'])); return v }) as any
}))
const navs = (page: any) => page.evaluate(() => (window as any).navs)
test('কাগজ উড়ে খোলে ও ফেরে, scroll মনে থাকে, টেনে পাতা বদল, দুইবার চেপে বড়', async ({ page }) => {
  await page.goto('/'); const f = await photo(page, 'কাগজ')
  for (let i = 0; i < 8; i++) { await add(page, i === 7 ? [f, await photo(page, 'দুই', { w: 760, h: 400 })] : [f]); await page.goto('/#/'); await expect(page.locator('button.doc')).toHaveCount(i + 1) }
  await page.waitForTimeout(500); await page.evaluate(() => { scrollTo(0, 420); (window as any).navs = [] }); const y = await page.evaluate(() => scrollY); expect(y).toBeGreaterThan(200)
  await page.locator('button.doc').nth(4).click(); await expect(page.locator('.sheetpic img')).toHaveCount(1); await page.waitForTimeout(500); expect(await page.evaluate(() => scrollY)).toBe(0)
  await btn(page, 'ফিরে যান').click(); await expect(page.locator('button.doc')).toHaveCount(8); await expect.poll(() => page.evaluate(() => scrollY)).toBe(y); await page.waitForTimeout(500); expect(await navs(page)).toEqual([['push', true], ['back', true]])
  await page.evaluate(() => scrollTo(0, 0)); await page.locator('button.doc').first().click(); await btn(page, 'পাতা ১').click(); await expect(page.getByRole('heading', { level: 1 })).toHaveText('পাতা ১'); await page.waitForTimeout(500)
  const v = page.locator('.viewer'), b = (await v.boundingBox())!, X = (k: number) => b.x + b.width * k, Y = b.y + 200, k = () => v.locator('>div').evaluate(e => new DOMMatrix(getComputedStyle(e).transform).a)
  await page.mouse.dblclick(X(.5), Y); await expect.poll(k).toBe(2.5); await page.mouse.dblclick(X(.5), Y); await expect.poll(k).toBe(1); await page.waitForTimeout(350)
  await page.mouse.move(X(.8), Y); await page.mouse.down(); await page.mouse.move(X(.3), Y, { steps: 5 }); await page.mouse.up(); await expect(page.getByRole('heading', { level: 1 })).toHaveText('পাতা ২'); await page.waitForTimeout(500)
  await btn(page, 'ফিরে যান').click(); await expect(page.locator('.pages li')).toHaveCount(2); await btn(page, 'ফিরে যান').click(); await expect(page.locator('button.doc')).toHaveCount(8)
})
test('পাত টেনে বন্ধ, অল্প টানলে ফেরে; ঘোরানো আর সাজানোয় আগের ছবি ঝলকায় না', async ({ page }) => {
  await page.goto('/'); await add(page, [await photo(page, 'এক'), await photo(page, 'দুই', { w: 760, h: 400 })]); await page.waitForTimeout(400); await btn(page, 'শেয়ার').click(); await page.waitForTimeout(400)
  const g = (await page.locator('.pull').boundingBox())!, pull = async (d: number) => { await page.mouse.move(g.x + 150, g.y + 20); await page.mouse.down(); await page.mouse.move(g.x + 150, g.y + 20 + d, { steps: 12 }); await page.waitForTimeout(120); await page.mouse.up() }
  await pull(40); await expect(page.locator('dialog')).toHaveCount(1); await page.waitForTimeout(300); await pull(220); await expect(page.locator('dialog')).toHaveCount(0); await expect(page.locator('.ghost')).toHaveCount(0)
  await btn(page, 'পাতা ১').click(); await page.waitForTimeout(500); await page.evaluate(() => { const w = window as any; w.gone = 0; new MutationObserver(() => { if (!document.querySelector('.viewer img')) w.gone++ }).observe(document.querySelector('.viewer')!, { subtree: true, childList: true }) })
  await btn(page, 'ঘোরান').click(); await expect.poll(() => page.locator('.viewer img').evaluate((i: HTMLImageElement) => i.naturalWidth > i.naturalHeight)).toBe(true); expect(await page.evaluate(() => (window as any).gone)).toBe(0)
  await expect.poll(() => page.locator('.viewer img').evaluate(i => new DOMMatrix(getComputedStyle(i.parentElement!).transform).b)).toBe(0)
})
