# খোঁজপাতা (Khojpata)

অফলাইন ডকুমেন্ট স্ক্যানার। কাগজের ছবি → কিনারা কাটা → পরিষ্কার PDF/JPG, বাংলা + English OCR, লেখার ভেতরে খোঁজা। Account, বিজ্ঞাপন, watermark বা server নেই।

## চালানো (Node 24+)

    npm ci
    npm run dev          # browser এ http://localhost:5173
    npm test             # unit test
    npm run build && npx playwright install chromium && npm run e2e

## APK

GitHub এ push করলে **Actions → Build APK** থেকে `khojpata-debug-apk` নামান। নিজের PC তে: `npm run android`, তারপর Android Studio তে `android/` খুলুন।

**Update এর আগে ব্যাকআপ নিন।** Debug key প্রতিবার আলাদা হলে নতুন APK বসাতে পুরোনোটা মুছতে হয়, আর তাতে সব কাগজ মুছে যায়। একই key রাখতে: নিজের `~/.android/debug.keystore` base64 করে repo secret `DEBUG_KEYSTORE_B64` এ দিন।

## কোথায় কী

- `src/lib/pixels.ts` কিনারা খোঁজা, সোজা করা, filter · `db.ts` ডেটা · `ocr.ts` OCR · `export.ts` PDF, zip · `native.ts` Android scanner ও share
- `src/ui/` স্ক্রিন · `design/` রং ও মাপ · `site/` landing page

## Licence

ব্যবহৃত: Tesseract.js ও tessdata (Apache-2.0), Noto Sans Bengali (OFL), Lucide (ISC), pdf-lib, Preact, Capacitor (MIT)। Google এর document scanner Play services এর অংশ।
