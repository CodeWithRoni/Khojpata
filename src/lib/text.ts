/** বাংলায় য়/ড়/ঢ় দুইভাবে লেখা যায়; NFC করলে এক রকম হয়। ZWJ/ZWNJ খোঁজায় বাধা দেয়, তাই বাদ। */
export const norm = (s: string) => s.normalize('NFC').replace(/[\u200c\u200d]/g, '').replace(/\s+/g, ' ').trim().toLowerCase()

/** সব শব্দ থাকলে তবেই মিল। */
export const matches = (query: string, ...fields: string[]) => {
  const hay = norm(fields.join('\n'))
  return norm(query).split(' ').filter(Boolean).every(w => hay.includes(w))
}

export const snippet = (text: string, query: string, pad = 32) => {
  const clean = text.normalize('NFC').replace(/[\u200c\u200d]/g, '').replace(/\s+/g, ' ')
  const first = norm(query).split(' ')[0]
  const i = first ? clean.toLowerCase().indexOf(first) : -1
  if (i < 0) return ''
  const a = Math.max(0, i - pad), b = Math.min(clean.length, i + first.length + pad)
  return (a ? '…' : '') + clean.slice(a, b) + (b < clean.length ? '…' : '')
}

/** কাগজের প্রথম অর্থপূর্ণ লাইন থেকে নাম। OCR এর আবর্জনা হলে ''। */
export const titleFrom = (text: string) => {
  for (const raw of text.normalize('NFC').split('\n').slice(0, 6)) {
    const l = raw.replace(/\s+/g, ' ').trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M})]+$/gu, '')
    const good = l.match(/[\p{L}\p{M}\p{N} ]/gu)?.length ?? 0
    if ((l.match(/\p{L}/gu)?.length ?? 0) < 3 || good / l.length < 0.8) continue
    if (l.length <= 40) return l
    return l.slice(0, 41).replace(/\s+\S*$/, '').slice(0, 40)
  }
  return ''
}

export const safeFileName = (s: string) =>
  s.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 60).trim() || 'document'

/** PDF password এ শুধু English অক্ষর, সংখ্যা ও চিহ্ন; বাংলা সব reader এ এক রকম কাজ করে না। */
export const okPassword = (s: string) => /^[\x21-\x7e]{4,64}$/.test(s)
