import { useEffect, useState } from 'preact/hooks'
import { ArrowLeft, ArrowRight, Camera, Copy, Images, Pencil, Share2, Tag, TextSelect, Trash2, X } from 'lucide-preact'
import { deletePage, getDoc, getPage, getPages, patchDoc, patchPage, restore, trash, type Doc as D } from '../lib/db.ts'
import { makeJpgs, makePdf, type PageSize, type Quality } from '../lib/export.ts'
import { download, isNative, share } from '../lib/native.ts'
import { requestOcr } from '../lib/ocr.ts'
import { bytes, t } from '../lib/i18n.ts'
import { Bar, Btn, Choice, Confirm, Empty, Pic, Prompt, Sheet, go, leave, oops, toast, useLive } from './kit.tsx'
import { useCapture } from './capture.tsx'

export const Gone = () => <><Bar title="" back={() => go('/')} /><main><Empty title={t('gone')} body={t('goneBody')}><Btn kind="primary" onClick={() => go('/')}>{t('home')}</Btn></Empty></main></>

export function DocView({ id }: { id: string }) {
  const live = useLive(async () => { const d = await getDoc(id); return d && !d.deletedAt ? { d, pages: await getPages(d) } : null }, [id])
  const [dlg, setDlg] = useState<'' | 'name' | 'share' | 'tags'>(''), [del, setDel] = useState<number | null>(null), cap = useCapture(id, null)
  if (!live) return <><Bar title={t('loading')} back={() => leave()} /><main /></>
  if (!live.v) return <Gone />
  const { d, pages } = live.v
  const swap = (i: number, j: number) => void patchDoc(id, c => { const p = [...c.pageIds]; if (p[i] !== pages[i].id || !p[j]) return {}; [p[i], p[j]] = [p[j], p[i]]; return { pageIds: p } }).catch(oops)
  const remove = () => { go('/'); trash([id]).then(() => toast(t('trashed', { n: 1 }), t('undo'), () => void restore([id])), oops) }
  return <>
    <Bar title={<button type="button" class="name" onClick={() => setDlg('name')} aria-label={`${d.title}, ${t('rename')}`}><span>{d.title}</span><Pencil size={16} aria-hidden="true" /></button>} back={() => leave()}>
      <Btn icon={Tag} label={t('tags')} onClick={() => setDlg('tags')} /><Btn icon={Trash2} label={t('del')} onClick={remove} /></Bar>
    <main>
      {!!d.tags.length && <p class="tg pad">{d.tags.join(' · ')}</p>}
      <ol class="pages">{pages.map((p, i) => <li key={p.id}>
        <button type="button" class="sheetpic" aria-label={`${t('page', { n: i + 1 })}, ${t('edit')}`} onClick={() => go(`/d/${id}/p/${p.id}`)}><Pic id={p.id} kind="view" rev={p.rev} alt="" />{p.needsCheck && <span class="flag">{t('check')}</span>}</button>
        <div class="row tools"><b>{t('page', { n: i + 1 })}</b>
          <Btn icon={ArrowLeft} label={`${t('page', { n: i + 1 })}: ${t('earlier')}`} disabled={!i} onClick={() => swap(i, i - 1)} /><Btn icon={ArrowRight} label={`${t('page', { n: i + 1 })}: ${t('later')}`} disabled={i === pages.length - 1} onClick={() => swap(i, i + 1)} />
          <Btn icon={TextSelect} label={`${t('page', { n: i + 1 })}: ${t('text')}`} onClick={() => go(`/d/${id}/t/${p.id}`)} />
          <Btn icon={Trash2} label={`${t('page', { n: i + 1 })}: ${t('del')}`} onClick={() => pages.length > 1 ? setDel(i) : toast(t('lastPage'))} /></div>
      </li>)}</ol>
    </main>
    {cap.inputs}
    <nav class="dock"><Btn icon={Images} disabled={cap.busy} onClick={cap.pick}>{t('gallery')}</Btn><Btn icon={Camera} disabled={cap.busy} onClick={cap.scan}>{t('addPage')}</Btn><Btn icon={Share2} kind="primary" class="fab" disabled={cap.busy} onClick={() => setDlg('share')}>{t('share')}</Btn></nav>
    {dlg === 'name' && <Prompt title={t('rename')} label={t('title')} value={d.title} action={t('save')} onClose={() => setDlg('')} onYes={v => void patchDoc(id, () => ({ title: v, autoTitle: false })).catch(oops)} />}
    {dlg === 'share' && <Export doc={d} onClose={() => setDlg('')} />}
    {dlg === 'tags' && <Tags doc={d} onClose={() => setDlg('')} />}
    {del !== null && pages[del] && <Confirm title={t('delPageQ', { n: del + 1 })} body={t('delPageBody')} action={t('del')} onClose={() => setDel(null)} onYes={() => void deletePage(id, pages[del].id).catch(oops)} />}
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
  useEffect(() => { let on = true; setFiles(null); (fmt === 'pdf' ? makePdf(doc, size, q).then(f => [f]) : makeJpgs(doc, q)).then(f => on && setFiles(f), () => on && setFiles('err')); return () => { on = false } }, [fmt, size, q])
  const ok = Array.isArray(files) ? files : null
  return <Sheet title={t('share')} onClose={onClose}>
    <Choice label={t('format')} value={fmt} options={[['pdf', 'PDF'], ['jpg', 'JPG']]} onPick={setFmt} />
    {fmt === 'pdf' && <Choice label={t('size')} value={size} options={[['A4', 'A4'], ['Letter', 'Letter'], ['Fit', t('fit')]]} onPick={setSize} />}
    <Choice label={t('quality')} value={q} options={[['high', t('high')], ['medium', t('medium')], ['low', t('low')]]} onPick={setQ} />
    <p role="status" class="muted">{files === 'err' ? t('failed') : ok ? t('ready', { s: bytes(ok.reduce((s, f) => s + f.size, 0)) }) : t('making')}</p>
    <div class="row end">{!isNative && <Btn disabled={!ok} onClick={() => void download(ok!).catch(oops)}>{t('download')}</Btn>}<Btn kind="primary" icon={Share2} disabled={!ok} onClick={() => void share(ok!).catch(oops)}>{t('share')}</Btn></div></Sheet>
}

export function TextView({ docId, id }: { docId: string; id: string }) {
  const live = useLive(() => getPage(id), [id]), [draft, setDraft] = useState<string | null>(null), [ask, setAsk] = useState(false)
  if (!live) return <><Bar title={t('text')} back={() => leave(`/d/${docId}`)} /><main /></>
  const p = live.v; if (!p) return <Gone />
  const val = draft ?? p.text, dirty = draft !== null && draft !== p.text, wait = p.ocr === 'pending' || p.ocr === 'running'
  const save = () => patchPage(id, () => ({ text: val.normalize('NFC'), edited: true, ocr: 'done' })).then(() => { setDraft(null); toast(t('saved')) }, oops)
  const read = () => { setDraft(null); requestOcr(id).catch(oops) }
  return <><Bar title={t('text')} back={() => leave(`/d/${docId}`)}>{p.ocr === 'done' && <Btn onClick={() => p.edited || dirty ? setAsk(true) : read()}>{t('again')}</Btn>}</Bar>
    <main class="textview"><div class="ref" tabIndex={0} role="region" aria-label={t("page", { n: 1 }).replace(/\s.*/, "")}><Pic id={id} kind="view" rev={p.rev} alt="" /></div>
      {wait ? <div class="wait" role="status"><i /><p>{t('ocrWait')}</p></div>
        : p.ocr === 'off' || p.ocr === 'failed' ? <Empty title={t(p.ocr === 'off' ? 'ocrOff' : 'ocrFail')}><Btn kind="primary" onClick={read}>{t('readNow')}</Btn></Empty>
          : <label class="field grow"><span>{val ? t('text') : t('ocrNone')}</span><textarea value={val} spellcheck={false} onInput={e => setDraft(e.currentTarget.value)} /></label>}</main>
    {p.ocr === 'done' && <nav class="dock"><Btn icon={Copy} disabled={!val} onClick={() => navigator.clipboard.writeText(val).then(() => toast(t('copied')), oops)}>{t('copy')}</Btn><Btn kind="primary" class="fab" disabled={!dirty} onClick={save}>{t('save')}</Btn></nav>}
    {ask && <Confirm title={t('again')} body={t('againQ')} action={t('again')} onClose={() => setAsk(false)} onYes={read} />}</>
}
