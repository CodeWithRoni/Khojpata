# Components

মাপ আমাদের নিজের ঠিক করা। Icon: Lucide বা Material Symbols। সব লেখা নতুন করে লেখা।
সাধারণ নিয়ম: touch target ≥ 48dp · focus ring 2dp `accent` · TalkBack label বাংলা ও English এ · font 200% এ লেখা কাটবে না।

| component | variants | states | tokens | a11y | used on |
| --- | --- | --- | --- | --- | --- |
| Button | primary, secondary, ghost, danger; 40/48dp | default, pressed, focus, disabled, loading | accent/on-accent, danger/on-danger, radius md | loading এও label পড়বে | সব |
| Icon button | plain, selected | default, pressed, focus, disabled | text, accent-soft | contentDescription লাগবেই | S01, S04 |
| Scan FAB | এক | default, pressed, scanner খুলছে | accent, radius pill, 64dp | "নতুন স্ক্যান" | S01, S06 |
| Document card | list, grid | default, selected, OCR চলছে, ফাইল নেই | surface, border, radius md | নাম + পাতার সংখ্যা + তারিখ একসাথে পড়বে | S01, S06, S07, S14 |
| Page thumbnail | normal, dragging | default, selected, processing, failed | border, accent | drag এর বিকল্প "আগে/পরে সরান" action | S04 |
| Filter chip | ছবির preview সহ | default, selected, processing | accent-soft | রঙের সাথে টিকচিহ্নও | S03 |
| Crop handle | corner, edge | default, dragging, invalid quad | accent, scrim | magnifier; ঠেলে সরানোর বোতাম | S03 |
| Bottom sheet | actions, export | open, busy, error | surface, radius lg | back চাপলে বন্ধ | S04, S09 |
| Dialog | confirm, input | default, error | surface, danger | বোতামে কাজের নাম: "মুছুন", "ঠিক আছে" নয় | S06, S14 |
| Text field | text, password | default, focus, error, disabled | border-input, danger | error লেখা দিয়ে, শুধু রঙে নয় | S04, S08, S09 |
| Search bar | এক | empty, typing, results, no result | surface | ফলের সংখ্যা ঘোষণা | S07 |
| Tag chip | read, removable, add | default, selected, focus | accent-soft | মোছার আলাদা label | S05 |
| Selection bar | এক | ১টা, অনেক, action চলছে | surface | "৩টি বাছাই করা" ঘোষণা | S01, S06 |
| Progress | bar, spinner | চলছে, থামানো যায়, failed | accent | শতাংশ পড়বে | S08, S09, S13 |
| Snackbar | info, undo, error | visible | text উল্টো bg | undo অন্তত ৮ সেকেন্ড | সব |
| Empty state | home, folder, search, trash | এক | text-muted | একটা মূল বোতাম | S01, S06, S07, S14 |
| Settings row | link, switch, value | default, disabled | text, text-muted | পুরো row টাই switch | S13 |
| Signature canvas | draw, place | empty, drawing, saved | bg, border-input | আঁকার বিকল্প: ছবি import | S10 |

## Empty ও error লেখার নমুনা

- Home: "এখনো কোনো কাগজ নেই। প্রথমটা স্ক্যান করুন।"
- Search: "“{লেখা}” পাওয়া যায়নি। OCR শেষ না হলে লেখার ভেতরে খোঁজা যাবে না।"
- OCR failed: "লেখা পড়া যায়নি। আলোতে আরও সোজা করে আবার স্ক্যান করুন।"
- PDF password: "এই পাসওয়ার্ড ভুলে গেলে PDF আর খোলা যাবে না। আমরাও উদ্ধার করতে পারব না।"

## নড়াচড়া (0.3.0)

- নায়ক কাগজ নিজে: চাপা কাগজটাই বড় হয়ে খোলে, ফিরলে নিজের জায়গায় বসে (`view-transition-name: paper`, `src/ui/motion.ts`)। বাকি সব শান্ত।
- স্ক্রিন বদল 340ms, ছোট সাড়া 140ms, সরা 280ms। নিজে থেকে কিছু নড়ে না, শুধু চলমান কাজ (লেখা পড়ার আলো) ছাড়া।
- পাত টেনে নামালে বন্ধ, পাতা টেনে আগে/পরে, দুইবার চেপে বড়। প্রতিটার বোতামও আছে।
- ফোনে "Remove animations" চালু থাকলে সব নড়াচড়া বন্ধ। পুরোনো WebView এ স্ক্রিন সরাসরি বদলায়।
- Font: Anek Bangla (UI)। কাগজের উপর লেখা আর জলছাপে Noto Sans Bengali।
