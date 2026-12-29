import { test as base, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'

/** console error, page error বা বাইরের network request হলে test fail। */
export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const bad: string[] = []
    page.on('console', m => m.type() === 'error' && !/^(Warning: Parameter not found|Image too small to scale|Line cannot be recognized)/.test(m.text()) && bad.push(m.text())); page.on('pageerror', e => bad.push(String(e)))
    page.on('request', r => { if (/^https?:/.test(r.url()) && !r.url().startsWith('http://localhost:4173')) bad.push('network ' + r.url()) })
    await use(page); expect(bad).toEqual([])
  },
})
export { expect }
const font = readFileSync('node_modules/@fontsource/noto-sans-bengali/files/noto-sans-bengali-bengali-400-normal.woff2').toString('base64')
/** কালো টেবিলে বাঁকা করে রাখা কাগজের ছবি। */
export async function photo(page: Page, text: string, o: { flat?: boolean; w?: number; h?: number } = {}) {
  const p = await page.context().newPage(); await p.setViewportSize({ width: 900, height: 1200 })
  const w = o.w ?? 620, h = o.h ?? 860
  await p.setContent(`<style>@font-face{font-family:B;src:url(data:font/woff2;base64,${font})}body{margin:0;height:1200px;display:grid;place-items:center;background:${o.flat ? '#fff' : 'linear-gradient(120deg,#4a3b30,#2c2420)'}}div{box-sizing:border-box;width:${w}px;height:${h}px;padding:50px;background:linear-gradient(100deg,#fff,#cfcac0);font:30px/1.7 B,serif;white-space:pre-line;${o.flat ? 'background:#fff' : 'transform:perspective(1500px) rotateX(12deg) rotateZ(4deg)'}}</style><div>${text}</div>`)
  await p.evaluate(() => document.fonts.ready); const buffer = await p.screenshot(); await p.close()
  return { name: 'photo.png', mimeType: 'image/png', buffer }
}
export const add = async (page: Page, files: any) => { await page.getByTestId('gallery').setInputFiles(files); await expect(page).toHaveURL(/#\/d\/[\w-]+$/) }
export const axe = async (page: Page) => { const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze(); expect(r.violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(' | ')}`)).toEqual([]) }
export const shot = (page: Page, id: string) => page.screenshot({ path: `test-results/screens/${id}.png` })
