// OCR ফাইল public/ এ আনে, আর design token থেকে CSS বানায়।
import { cpSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
mkdirSync('public/ocr', { recursive: true })
// .gz রাখলে Android এর asset packaging নাম বদলে দিতে পারে, তাই খুলে রাখা।
for (const l of ['ben', 'eng'])
  writeFileSync(`public/ocr/${l}.traineddata`, gunzipSync(readFileSync(`node_modules/@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`)))
for (const f of readdirSync('node_modules/tesseract.js-core')) if (/lstm\.wasm\.js$/.test(f)) copyFileSync(`node_modules/tesseract.js-core/${f}`, `public/ocr/${f}`)
copyFileSync('node_modules/tesseract.js/dist/worker.min.js', 'public/ocr/worker.min.js')
mkdirSync('public/pdf', { recursive: true })
copyFileSync('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'public/pdf/pdf.worker.min.mjs')
for (const d of ['cmaps', 'standard_fonts', 'wasm']) cpSync(`node_modules/pdfjs-dist/${d}`, `public/pdf/${d}`, { recursive: true })
const L = JSON.parse(readFileSync('design/tokens.json')), D = JSON.parse(readFileSync('design/tokens.dark.json'))
const vars = (o, p = '') => Object.entries(o).map(([k, v]) => `  --${p}${k}: ${v};`).join('\n')
const dark = vars(D.color)
writeFileSync('src/tokens.css', `/* scripts/assets.mjs এর তৈরি, হাতে বদলাবেন না */
:root {
  color-scheme: light;
${vars(L.color)}
${L.space.map(v => `  --s${v}: ${v}px;`).join('\n')}
${vars(Object.fromEntries(Object.entries(L.radius).map(([k, v]) => [k, v + 'px'])), 'r-')}
${Object.entries(L.type).map(([k, v]) => `  --t-${k}: ${v.weight} ${v.size / 16}rem/${v.line / v.size} "Anek Bangla Variable", "Noto Sans Bengali", sans-serif;`).join('\n')}
  --touch: ${L.touch.min}px;
  --fast: ${L.motion.fast};
  --base: ${L.motion.base};
  --ease: ${L.motion.ease};
}
:root[data-theme="dark"] {\n  color-scheme: dark;\n${dark}\n}
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {\n  color-scheme: dark;\n${dark}\n} }
`)
