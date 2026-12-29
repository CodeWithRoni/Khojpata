// বাংলা OCR পরীক্ষা: কৃত্রিম কাগজের ছবি বানিয়ে character error rate মাপে।
import { chromium } from '@playwright/test'
import { createWorker } from 'tesseract.js'
import { readFileSync } from 'node:fs'
const CHROME = process.env.CHROME || '/usr/bin/google-chrome'
const f = (s,w) => `data:font/woff2;base64,${readFileSync(`node_modules/@fontsource/noto-sans-bengali/files/noto-sans-bengali-${s}-${w}-normal.woff2`).toString('base64')}`
const docs = {
 notice: `নোটিশ\nএতদ্বারা সকল শিক্ষার্থীকে জানানো যাচ্ছে যে আগামী রবিবার বিদ্যালয় বন্ধ থাকবে।\nপরীক্ষার নতুন তারিখ পরে জানানো হবে।\nপ্রধান শিক্ষক`,
 bill: `বিদ্যুৎ বিল\nগ্রাহকের নাম: রহিম উদ্দিন\nমিটার নম্বর: ৪৫৮৭২১\nমোট টাকা: ১২৫০.০০\nপরিশোধের শেষ তারিখ: ১৫/০১/২০২৭`,
 mixed: `Invoice No: 20451\nকম্পিউটার সার্ভিসিং ও মেরামত\nKeyboard and Mouse 2 pcs\nসর্বমোট: ৩৫০০ টাকা\nThank you for your business`,
}
const lev=(a,b)=>{let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){let q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=q}return p[b.length]}
const norm=s=>[...s.normalize('NFC').replace(/[\u200c\u200d]/g,'').replace(/\s+/g,' ').trim()]
const b = await chromium.launch({executablePath:CHROME}); const pg = await b.newPage({viewport:{width:1240,height:900}})
const shots={}
for (const [k,t] of Object.entries(docs)) for (const [mode,css] of [['clean',''],['phone','filter:blur(1.1px) contrast(.62) brightness(.8);transform:rotate(1.2deg)']]) {
  await pg.setContent(`<style>@font-face{font-family:B;src:url(${f('bengali',400)})}body{margin:0;background:#fff}div{font:34px/1.7 B,serif;padding:70px;white-space:pre-line;${css}}</style><div>${t}</div>`)
  await pg.evaluate(()=>document.fonts.ready); shots[k+'/'+mode]=await pg.screenshot()
}
await b.close()
for (const lang of [['ben','eng'],['ben']]) {
  const {mkdtempSync,copyFileSync}=await import('node:fs'); const dir=mkdtempSync('/tmp/td-')
  for(const l of lang) copyFileSync(`node_modules/@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`,`${dir}/${l}.traineddata.gz`)
  const w = await createWorker(lang,1,{langPath:dir,cachePath:dir})
  for (const [k,img] of Object.entries(shots)) { const t0=Date.now(); const {data}=await w.recognize(img); const a=norm(docs[k.split('/')[0]]),r=norm(data.text)
    console.log(lang.join('+').padEnd(8),k.padEnd(13),'CER',(100*lev(a,r)/a.length).toFixed(1)+'%',Date.now()-t0+'ms'); if(process.argv[2])console.log(data.text) }
  await w.terminate()
}
