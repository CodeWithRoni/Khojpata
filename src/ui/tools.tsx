import { useEffect, useRef, useState } from 'preact/hooks'
import { BookOpen, Camera, Copy, FileInput, IdCard, Images, QrCode, ScanFace } from 'lucide-preact'
import { addPages } from '../lib/db.ts'
import { bookQuads, decode, photoSheet, toBlob } from '../lib/image.ts'
import { nativeCode } from '../lib/native.ts'
import { NeedPassword, pdfToImages } from '../lib/pdfin.ts'
import { settings } from '../lib/settings.ts'
import { stamp, t } from '../lib/i18n.ts'
import { Bar, Btn, Choice, Confirm, Empty, Prompt, Sheet, Slide, go, leave, swapTo, oops, toast } from './kit.tsx'
import { useCapture } from './capture.tsx'

/** PDF বাছা -> দরকার হলে password -> প্রতি পাতা আলাদা করে সেভ। */
export function usePdf(folderId: string | null) {
  const ref = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(''), [ask, setAsk] = useState<{ f: File; wrong: boolean } | null>(null)
  const run = async (f: File, password?: string) => {
    setBusy(t('making')); let docId: string | null = null
    try {
      const r = await pdfToImages(f, password, async (b, n, m) => { setBusy(t('adding', { n, m })); const a = await addPages(docId ?? { title: f.name.replace(/\.pdf$/i, '').normalize('NFC') || 'PDF', folderId }, [b], { crop: false, ocr: settings.value.autoOcr }); docId = a.docId ?? docId })
      if (r.done < r.total) toast(t('pdfCut', { n: r.done, m: r.total }))
    } catch (e) { e instanceof NeedPassword ? setAsk({ f, wrong: e.wrong }) : toast(t('pdfBad')) } finally { setBusy('') }
    if (docId) go(`/d/${docId}`)
  }
  const ui = <><input ref={ref} data-testid="pdf" type="file" accept="application/pdf,.pdf" hidden onChange={e => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) void run(f) }} />{busy && <div class="busy" role="status"><i /><span>{busy}</span></div>}
    {ask && <Prompt key={String(ask.wrong)} title={t('pdfPass')} label={t(ask.wrong ? 'pdfWrong' : 'passField')} action={t('open')} onClose={() => setAsk(null)} onYes={v => { const { f } = ask; setAsk(null); void run(f, v) }} />}</>
  return { pick: () => { if (!busy) ref.current?.click() }, ui, busy: !!busy }
}
export function ToolSheet({ onClose, onPdf }: { onClose: () => void; onPdf: () => void }) {
  const items = [[IdCard, 'idcard', 'idcardSub', '/card'], [ScanFace, 'idphoto', 'idphotoSub', '/photo'], [BookOpen, 'book', 'bookSub', '/book'], [QrCode, 'code', 'codeSub', '/code'], [FileInput, 'pdfIn', 'pdfInSub', '']] as const
  return <Sheet title={t('tools')} onClose={onClose}><div class="menu">{items.map(([I, k, s, to]) => <button type="button" onClick={() => { onClose(); to ? go(to) : onPdf() }}><I size={24} aria-hidden="true" /><span class="two"><b>{t(k)}</b><small>{t(s)}</small></span></button>)}</div></Sheet>
}

export function BookView() {
  const cap = useCapture(null, null, { quads: bookQuads, plain: true })
  return <><Bar title={t('book')} back={() => leave()} /><main class="pad set"><p>{t('bookHint')}</p></main>{cap.inputs}<nav class="dock"><Btn icon={Images} disabled={cap.busy} onClick={cap.pick}>{t('gallery')}</Btn><Btn icon={Camera} kind="primary" class="fab" disabled={cap.busy} onClick={cap.scan}>{t('take')}</Btn></nav></>
}

export function CodeView() {
  const [got, setGot] = useState(''), [ask, setAsk] = useState(false)
  const cap = useCapture(null, null, { plain: true, limit: 1, onImages: async ([b]) => { const { default: jsQR } = await import('jsqr'); for (const m of [1000, 2000, 500]) { const i = await decode(b, m), r = jsQR(i.data, i.width, i.height); if (r?.data) return setGot(r.data) } setGot(''); toast(t('codeNone')) } })
  const scan = async () => { const r = await nativeCode(); r === null ? void cap.scan() : r && setGot(r) }, link = /^https?:\/\/\S+$/i.test(got.trim())
  return <><Bar title={t('code')} back={() => leave()} /><main class="pad set">{got ? <section aria-live="polite"><h2>{t('codeGot')}</h2><p class="result">{got}</p><div class="row wrap"><Btn icon={Copy} onClick={() => navigator.clipboard.writeText(got).then(() => toast(t('copied')), oops)}>{t('copy')}</Btn>{link && <Btn onClick={() => setAsk(true)}>{t('openLink')}</Btn>}</div></section> : <p>{t('codeHint')}</p>}</main>{cap.inputs}
    <nav class="dock"><Btn icon={Images} disabled={cap.busy} onClick={cap.pick}>{t('gallery')}</Btn><Btn icon={QrCode} kind="primary" class="fab" disabled={cap.busy} onClick={scan}>{t('scan')}</Btn></nav>
    {ask && <Confirm danger={false} title={t('linkQ')} body={got.trim()} action={t('openLink')} onClose={() => setAsk(false)} onYes={() => window.open(got.trim(), '_blank', 'noopener')} />}</>
}

const SIZES = { '35x45': [35, 45], '40x50': [40, 50], '45x55': [45, 55], '51x51': [51, 51], '20x25': [20, 25] } as const
export function PhotoView() {
  const [img, setImg] = useState<{ url: string; bmp: ImageBitmap } | null>(null), [size, setSize] = useState<keyof typeof SIZES>('35x45'), [z, setZ] = useState(1), [c, setC] = useState([0.5, 0.5]), [n, setN] = useState<'4' | '8' | '12' | '99'>('8'), [busy, setBusy] = useState(false), drag = useRef<number[] | null>(null), box = useRef<HTMLButtonElement>(null)
  const cap = useCapture(null, null, { plain: true, limit: 1, onImages: async ([b]) => { try { const bmp = await createImageBitmap(b); setImg(o => { if (o) URL.revokeObjectURL(o.url); return { url: URL.createObjectURL(b), bmp } }); setZ(1); setC([0.5, 0.45]) } catch { toast(t('badImages', { n: 1 })) } } })
  useEffect(() => () => { if (img) URL.revokeObjectURL(img.url) }, [])
  const [mw, mh] = SIZES[size], iw = img?.bmp.width ?? 1, ih = img?.bmp.height ?? 1, wide = iw / ih > mw / mh, cw = (wide ? ih * mw / mh : iw) / z, ch = (wide ? ih : iw * mh / mw) / z
  const fit = ([a, b]: number[]) => [Math.min(1 - cw / iw / 2, Math.max(cw / iw / 2, a)), Math.min(1 - ch / ih / 2, Math.max(ch / ih / 2, b))], [cx, cy] = fit(c), L = cx * iw - cw / 2, T = cy * ih - ch / 2
  const nudge = (dx: number, dy: number) => setC(fit([cx + dx * cw / iw, cy + dy * ch / ih]))
  const make = async () => { if (busy || !img) return; setBusy(true); try { const k = document.createElement('canvas'); k.width = Math.round(mw / 25.4 * 600); k.height = Math.round(mh / 25.4 * 600); const x = k.getContext('2d')!; x.imageSmoothingQuality = 'high'; x.drawImage(img.bmp, L, T, cw, ch, 0, 0, k.width, k.height); const one = await toBlob(k, 0.95)
    const r = await addPages({ title: t('photoTitle', { d: stamp() }), folderId: null }, [await photoSheet(one, mw, mh, +n), one], { crop: false, ocr: false }); if (!r.docId) throw 0; swapTo(`/d/${r.docId}`, 'push') } catch { oops(); setBusy(false) } }
  return <><Bar title={t('idphoto')} back={() => leave()} /><main class="pad set">{img ? <><p class="muted">{t('photoHint')}</p>
    <button type="button" ref={box} class="face" aria-label={t('frame')} style={{ aspectRatio: `${mw}/${mh}` }} onKeyDown={e => { const d = ({ ArrowLeft: [0.03, 0], ArrowRight: [-0.03, 0], ArrowUp: [0, 0.03], ArrowDown: [0, -0.03] } as Record<string, number[]>)[e.key]; if (d) { e.preventDefault(); nudge(d[0], d[1]) } }}
      onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = [e.clientX, e.clientY] }} onPointerMove={e => { if (!drag.current) return; const r = box.current!.getBoundingClientRect(); nudge((drag.current[0] - e.clientX) / r.width, (drag.current[1] - e.clientY) / r.height); drag.current = [e.clientX, e.clientY] }} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
      <img src={img.url} alt="" draggable={false} style={{ width: `${iw / cw * 100}%`, height: `${ih / ch * 100}%`, left: `${-L / cw * 100}%`, top: `${-T / ch * 100}%` }} /></button>
    <Slide label={t('zoomL')} min={1} max={4} step={0.02} value={z} onChange={setZ} />
    <Choice label={t('mm')} value={size} options={(Object.keys(SIZES) as (keyof typeof SIZES)[]).map(k => [k, k.replace('x', '×')])} onPick={setSize} /><Choice label={t('copies')} value={n} options={[['4', '4'], ['8', '8'], ['12', '12'], ['99', t('all')]]} onPick={setN} /></>
    : <Empty title={t('idphoto')} body={t('photoHint')} />}</main>{cap.inputs}
    <nav class="dock"><Btn icon={Images} disabled={cap.busy || busy} onClick={cap.pick}>{t('gallery')}</Btn><Btn icon={Camera} disabled={cap.busy || busy} onClick={cap.scan}>{t('take')}</Btn><Btn kind="primary" class="fab" disabled={!img || busy} onClick={make}>{t('makePage')}</Btn></nav></>
}
