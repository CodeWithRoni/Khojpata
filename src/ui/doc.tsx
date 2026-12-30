import { useEffect, useRef, useState } from 'preact/hooks'
import { Camera, Copy, Images, LayoutGrid, Pencil, Printer, ScanText, Share2, Tag, Trash2, X } from 'lucide-preact'
import { getDoc, getPage, getPages, patchDoc, patchPage, restore, trash, type Doc as D } from '../lib/db.ts'
import { makeJpgs, makePdf, type PageSize, type Quality } from '../lib/export.ts'
import { download, isNative, print, share } from '../lib/native.ts'
import { requestOcr } from '../lib/ocr.ts'
import { okPassword } from '../lib/text.ts'
import { bytes, date, t } from '../lib/i18n.ts'
import { Bar, Btn, Choice, Confirm, Empty, Pic, Prompt, Sheet, Switch, go, leave, oops, toast, useLive } from './kit.tsx'
import { useFlip } from './motion.ts'
import { useCapture } from './capture.tsx'

export const Gone = () => <><Bar title="" back={() => go('/')} /><main><Empty title={t('gone')} body={t('goneBody')}><Btn kind="primary" onClick={() => go('/')}>{t('home')}</Btn></Empty></main></>

export function DocView({ id }: { id: string }) {
  const live = useLive(async () => { const d = await getDoc(id); return d && !d.deletedAt ? { d, pages: await getPages(d) } : null }, [id])
  const [dlg, setDlg] = useState<'' | 'name' | 'share' | 'tags'>(''), cap = useCapture(id, null), list = useRef<HTMLElement>(null)
  useFlip(list, live?.v ? live.v.pages.map(p => p.id).join() : '')
  if (!live) return <><Bar title={t('loading')} back={() => leave()} /><main data-wait /></>
  if (!live.v) return <Gone />
  const { d, pages } = live.v
  const remove = () => { go('/'); trash([id]).then(() => toast(t('trashed', { n: 1 }), t('undo'), () => void restore([id])), oops) }
  return <>
    <Bar title={<button type="button" class="name" onClick={() => setDlg('name')} aria-label={`${d.title}, ${t('rename')}`}><span>{d.title}</span><Pencil size={16} aria-hidden="true" /></button>} back={() => leave()}>
      <Btn icon={Tag} label={t('tags')} onClick={() => setDlg('tags')} /><Btn icon={Trash2} label={t('del')} onClick={remove} /></Bar>
    <main>
      {!!d.tags.length && <p class="tg pad">{d.tags.map(x => <span>{x}</span>)}</p>}
      <ol class="pages" ref={list as any}>{pages.map((p, i) => <li key={p.id} data-k={p.id}>
        <button type="button" class="sheetpic" data-hero={p.id} aria-label={t('page', { n: i + 1 }) + (p.needsCheck ? `, ${t('check')}` : '')} onClick={() => go(`/d/${id}/${p.needsCheck ? 'e' : 'p'}/${p.id}`)}><Pic id={p.id} kind="view" rev={p.rev} alt="" />{p.ocr === 'running' && <i class="scanline" />}{p.needsCheck && <span class="flag">{t('check')}</span>}</button>
        <p class="no"><b>{t('page', { n: i + 1 })}</b>{(p.ocr === 'pending' || p.ocr === 'running') && <span>{t('reading')}</span>}</p>
      </li>)}</ol>
    </main>
    {cap.inputs}
    <nav class="dock"><Btn icon={Images} disabled={cap.busy} onClick={cap.pick}>{t('gallery')}</Btn><Btn icon={Camera} disabled={cap.busy} onClick={cap.scan}>{t('addPage')}</Btn><Btn icon={LayoutGrid} disabled={cap.busy} onClick={() => go(`/d/${id}/a`)}>{t('arrange')}</Btn><Btn icon={Share2} kind="primary" class="fab" disabled={cap.busy} onClick={() => setDlg('share')}>{t('share')}</Btn></nav>
    {dlg === 'name' && <Prompt title={t('rename')} label={t('title')} value={d.title} action={t('save')} onClose={() => setDlg('')} onYes={v => void patchDoc(id, () => ({ title: v, autoTitle: false })).catch(oops)} />}
    {dlg === 'share' && <Export doc={d} onClose={() => setDlg('')} />}
    {dlg === 'tags' && <Tags doc={d} onClose={() => setDlg('')} />}
  </>
}

function Tags({ doc, onClose }: { doc: D; onClose: () => void }) {
  const [v, set] = useState('')
  return <Sheet title={t('tags')} onClose={onClose}>
    <div class="chips">{doc.tags.map(x => <button type="button" class="chip" aria-label={t('removeTag', { t: x })} onClick={() => void patchDoc(doc.id, d => ({ tags: d.tags.filter(y => y !== x) }), false)}>{x}<X size={16} aria-hidden="true" /></button>)}</div>
    <form onSubmit={e => { e.preventDefault(); const n = v.normalize('NFC').trim(); if (n) void patchDoc(doc.id, d => ({ tags: [...new Set([...d.tags, n])] }), false).catch(oops); set('') }}><label class="field"><span>{t('addTag')}</span><input maxLength={30} value={v} onInput={e => set(e.currentTarget.value)} /></label>
      <div class="row end"><Btn onClick={onClose}>{t('close')}</Btn><Btn kind="primary" type="submit" disabled={!v.trim()}>{t('add')}</Btn></div></form></Sheet>
}

/** ফাইল আগে বানানো হয়, তাই মাপ দেখা যায় আর share এর চাপ browser এর কাছে বৈধ থাকে। */
function Export({ doc, onClose }: { doc: D; onClose: () => void }) {
  const [fmt, setFmt] = useState<'pdf' | 'jpg'>('pdf'), [size, setSize] = useState<PageSize>('A4'), [q, setQ] = useState<Quality>('high'), [files, setFiles] = useState<File[] | null | 'err'>(null)
  const [mark, setMark] = useState(false), [why, setWhy] = useState(''), [lock, setLock] = useState(false), [pw, setPw] = useState('')
  const stamp = mark && why.trim() ? t('stampText', { x: why.trim(), d: date(Date.now()) }) : '', password = fmt === 'pdf' && lock ? pw : ''
  const wait = (mark && !stamp) || (fmt === 'pdf' && lock && !okPassword(pw))
  useEffect(() => {
    let on = true; setFiles(null); if (wait) return
    const go = setTimeout(() => (fmt === 'pdf' ? makePdf(doc, { size, q, stamp, password }).then(f => [f]) : makeJpgs(doc, q, stamp)).then(f => on && setFiles(f), () => on && setFiles('err')), stamp || password ? 500 : 0)
    return () => { on = false; clearTimeout(go) }
  }, [fmt, size, q, stamp, password, wait])
  const ok = Array.isArray(files) ? files : null
  return <Sheet title={t('share')} onClose={onClose}>
    <Choice label={t('format')} value={fmt} options={[['pdf', 'PDF'], ['jpg', 'JPG']]} onPick={setFmt} />
    {fmt === 'pdf' && <Choice label={t('size')} value={size} options={[['A4', 'A4'], ['Letter', 'Letter'], ['Fit', t('fit')]]} onPick={setSize} />}
    <Choice label={t('quality')} value={q} options={[['high', t('high')], ['medium', t('medium')], ['low', t('low')]]} onPick={setQ} />
    <Switch label={t('stamp')} hint={t('stampHint')} on={mark} onChange={setMark} />
    {mark && <label class="field"><span>{t('purpose')}</span><input maxLength={50} placeholder={t('purposeEx')} value={why} onInput={e => setWhy(e.currentTarget.value)} /></label>}
    {fmt === 'pdf' && <Switch label={t('pass')} on={lock} onChange={setLock} />}
    {fmt === 'pdf' && lock && <label class="field"><span>{t('passField')}</span><input type="text" aria-describedby="pw-hint" autocomplete="off" autocapitalize="off" spellcheck={false} maxLength={64} value={pw} aria-invalid={!!pw && !okPassword(pw)} onInput={e => setPw(e.currentTarget.value)} /></label>}
    {fmt === 'pdf' && lock && <small id="pw-hint">{t('passHint')}</small>}
    <p role="status" class="muted">{wait ? '' : files === 'err' ? t('failed') : ok ? t('ready', { s: bytes(ok.reduce((s, f) => s + f.size, 0)) }) : t('making')}</p>
    <div class="row end wrap">{fmt === 'pdf' && !password && <Btn icon={Printer} disabled={!ok} onClick={() => void print(ok![0]).catch(oops)}>{t('print')}</Btn>}{!isNative && <Btn disabled={!ok} onClick={() => void download(ok!).catch(oops)}>{t('download')}</Btn>}<Btn kind="primary" icon={Share2} disabled={!ok} onClick={() => void share(ok!).catch(oops)}>{t('share')}</Btn></div></Sheet>
}

/** পাতার "লেখা" tab। */
export function TextPane({ id }: { id: string }) {
  const live = useLive(() => getPage(id), [id]), [draft, setDraft] = useState<string | null>(null), [ask, setAsk] = useState(false)
  const p = live?.v; if (!p) return <main data-wait />
  const val = draft ?? p.text, dirty = draft !== null && draft !== p.text, wait = p.ocr === 'pending' || p.ocr === 'running'
  const save = () => patchPage(id, () => ({ text: val.normalize('NFC'), edited: true, ocr: 'done' })).then(() => { setDraft(null); toast(t('saved')) }, oops)
  const read = () => { setDraft(null); requestOcr(id).catch(oops) }
  return <>
    <main class="textview"><div class="ref" tabIndex={0} role="region" aria-label={t('image')}><Pic id={id} kind="view" rev={p.rev} alt="" /></div>
      {wait ? <div class="wait" role="status"><i /><p>{t('ocrWait')}</p></div>
        : p.ocr === 'off' || p.ocr === 'failed' ? <Empty title={t(p.ocr === 'off' ? 'ocrOff' : 'ocrFail')}><Btn kind="primary" onClick={read}>{t('readNow')}</Btn></Empty>
          : <label class="field grow"><span>{val ? t('text') : t('ocrNone')}</span><textarea value={val} spellcheck={false} onInput={e => setDraft(e.currentTarget.value)} /></label>}</main>
    {p.ocr === 'done' && <nav class="dock"><Btn icon={Copy} disabled={!val} onClick={() => navigator.clipboard.writeText(val).then(() => toast(t('copied')), oops)}>{t('copy')}</Btn><Btn icon={ScanText} onClick={() => p.edited || dirty ? setAsk(true) : read()}>{t('again')}</Btn><Btn kind="primary" class="fab" disabled={!dirty} onClick={save}>{t('save')}</Btn></nav>}
    {ask && <Confirm title={t('again')} body={t('againQ')} action={t('again')} onClose={() => setAsk(false)} onYes={read} />}</>
}
