import { test, expect, photo, add } from './helpers.ts'
test('চাপ: 12MP ছবি, ৬০ পাতার PDF', async ({ page }) => {
  test.setTimeout(240000); await page.addInitScript(() => { localStorage.settings = JSON.stringify({ autoOcr: false }) }); await page.goto('/')
  const small = await photo(page, 'পাতা\nলেখা')
  const big = await page.evaluate(async b64 => { const b = await (await fetch('data:image/png;base64,' + b64)).blob(), m = await createImageBitmap(b), c = document.createElement('canvas'); c.width = 3000; c.height = 4000; c.getContext('2d')!.drawImage(m, 0, 0, 3000, 4000); return c.toDataURL('image/jpeg', .92).split(',')[1] }, small.buffer.toString('base64'))
  const f = { name: 'p.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(big, 'base64') }
  let t = Date.now(); await page.getByTestId('gallery').setInputFiles(Array(60).fill(f)); await expect(page).toHaveURL(/#\/d\//, { timeout: 200000 }); await expect(page.locator('.busy')).toHaveCount(0, { timeout: 200000 }); await expect(page.locator('.pages li')).toHaveCount(60); console.log('প্রতি পাতা', Math.round((Date.now() - t) / 60), 'ms')
  t = Date.now(); await page.getByRole('button', { name: 'শেয়ার', exact: true }).click(); const st = page.getByText(/^তৈরি:/); await expect(st).toBeVisible({ timeout: 60000 }); console.log('৬০ পাতার PDF', Date.now() - t, 'ms', await st.textContent())
})
