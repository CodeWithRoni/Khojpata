import { useMemo, useRef, useState } from 'preact/hooks'
import { Camera, CheckSquare, Search, Folder as FolderIcon, FolderInput, FolderPlus, Images, Merge, MoreVertical, Settings as Gear, Trash2, Wrench, X, ArrowUpDown, Check } from 'lucide-preact'
import { DAY, addFolder, allPages, deleteFolder, listDocs, listFolders, merge, patchDoc, renameFolder, restore, trash, type Doc } from '../lib/db.ts'
import { matches, norm, snippet } from '../lib/text.ts'
import { setSetting, settings } from '../lib/settings.ts'
import { date, t } from '../lib/i18n.ts'
import { Bar, Btn, Choice, Confirm, Empty, Pic, Prompt, Sheet, go, oops, toast, useLive } from './kit.tsx'
import { buzz } from '../lib/native.ts'
import { useFlip } from './motion.ts'
import { useCapture } from './capture.tsx'
import { ToolSheet, usePdf } from './tools.tsx'

let kept = { q: '', y: 0 } // কাগজ খুলে ফিরে এলে খোঁজা থেকে যায়
export function Home({ folderId }: { folderId: string | null }) {
  const live = useLive(async () => ({ docs: (await listDocs()).filter(d => !d.deletedAt), folders: await listFolders(), pages: new Map((await allPages()).map(p => [p.id, p])) }), [])?.v
  const [q, setQ] = useState(folderId ? '' : kept.q), [tag, setTag] = useState(''), [sel, setSel] = useState<string[] | null>(null)
  const [dlg, setDlg] = useState<'' | 'folder' | 'sort' | 'move' | 'merge' | 'tools' | 'more' | 'rename' | 'delFolder'>('')
  const cap = useCapture(null, folderId), pdf = usePdf(folderId), hold = useRef(0), held = useRef(false), sort = settings.value.sort
  if (!folderId) kept.q = q
  const folder = live?.folders.find(f => f.id === folderId)
  const tags = useMemo(() => [...new Set(live?.docs.flatMap(d => d.tags) ?? [])].sort((a, b) => a.localeCompare(b, 'bn')), [live])
  const textOf = (d: Doc) => d.pageIds.map(p => live!.pages.get(p)?.text ?? '').join('\n')
  const docs = useMemo(() => (live?.docs ?? [])
    .filter(d => (q.trim() || tag || d.folderId === folderId || (!folderId && !live!.folders.some(f => f.id === d.folderId))) && (!folderId || d.folderId === folderId) && (!tag || d.tags.includes(tag)) && matches(q, d.title, d.tags.join(' '), textOf(d)))
    .sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title, 'bn', { numeric: true }) : sort === 'created' ? b.createdAt - a.createdAt : b.updatedAt - a.updatedAt), [live, q, tag, folderId, sort])
  const listRef = useRef<HTMLElement>(null), big = settings.value.view === 'grid' && !q.trim()
  useFlip(listRef, live ? `${big}${docs.map(d => d.id)}${live.folders.map(f => f.id)}` : '')
  const mark = (x: string) => { const w = norm(q).split(' ')[0], i = x.toLowerCase().indexOf(w); return i < 0 ? x : <>{x.slice(0, i)}<mark>{x.slice(i, i + w.length)}</mark>{x.slice(i + w.length)}</> }
  const picked = (sel ?? []).filter(i => docs.some(d => d.id === i))
  const toggle = (id: string) => setSel(s => !s ? [id] : s.includes(id) ? s.filter(x => x !== id) : [...s, id])
  const act = (p: Promise<unknown>) => { setSel(null); p.catch(oops) }
  const remove = () => { const ids = picked; act(trash(ids).then(() => toast(t('trashed', { n: ids.length }), t('undo'), () => void restore(ids)))) }
  const first = live?.docs.find(d => d.id === picked[0])

  return <>
    {sel ? <header class="bar on"><Btn icon={X} label={t('cancel')} onClick={() => setSel(null)} /><h1 aria-live="polite">{t('selected', { n: picked.length })}</h1></header>
      : <Bar title={folderId ? folder?.name ?? '' : 'খোঁজপাতা'} back={folderId ? () => go('/') : undefined}>
        {!!docs.length && <Btn icon={CheckSquare} label={t('select')} onClick={() => setSel([])} />}
        <Btn icon={ArrowUpDown} label={t('sort')} onClick={() => setDlg('sort')} />
        {folderId ? <Btn icon={MoreVertical} label={t('more')} onClick={() => setDlg('more')} /> : <Btn icon={Gear} label={t('settings')} onClick={() => go('/settings')} />}
      </Bar>}
    <main class="home" ref={listRef} data-wait={live ? undefined : ''}>
      <label class="find"><Search size={22} aria-hidden="true" /><input class="search" type="search" aria-label={t('search')} placeholder={t('search')} value={q} onInput={e => setQ(e.currentTarget.value)} /></label>
      {!!tags.length && <div class="chips">{tags.map(x => <button type="button" class="chip" aria-pressed={x === tag} onClick={() => setTag(x === tag ? '' : x)}>{x}</button>)}</div>}
      {!folderId && !q.trim() && !tag && live && <div class="folders">
        {live.folders.map(f => <button type="button" class="folder" key={f.id} data-k={f.id} onClick={() => go(`/f/${f.id}`)}><b>{f.name}</b><small>{live.docs.filter(d => d.folderId === f.id).length.toLocaleString(settings.value.lang === 'bn' ? 'bn-BD' : 'en')}</small><i aria-hidden="true" /></button>)}
        <button type="button" class="new" onClick={() => setDlg('folder')}><FolderPlus size={20} aria-hidden="true" /><span>{t('newFolder')}</span></button>
      </div>}
      {!folderId && !q.trim() && !sel && live && live.docs.length >= 10 && Date.now() - settings.value.backupAsk > 30 * DAY && <div class="remind"><p>{t('remind', { n: live.docs.length })}</p><div class="row"><Btn kind="primary" onClick={() => go('/settings')}>{t('remindGo')}</Btn><Btn onClick={() => setSetting({ backupAsk: Date.now() })}>{t('later2')}</Btn></div></div>}
      {!live ? <ul class={`docs ${big ? 'big' : ''}`} aria-label={t('loading')}>{[1, 2, 3].map(i => <li key={i}><div class="doc"><span class="ph thumb" /><span class="ph line" /></div></li>)}</ul>
        : docs.length ? <ul class={`docs ${big ? 'big' : ''}`}>{docs.map(d => {
          const ps = d.pageIds.map(p => live.pages.get(p)).filter(Boolean), p0 = ps[0], on = sel?.includes(d.id), sn = q.trim() && snippet(textOf(d), q)
          return <li key={d.id} data-k={d.id}><button type="button" class="doc" aria-pressed={sel ? !!on : undefined}
            onPointerDown={() => { held.current = false; hold.current = window.setTimeout(() => { held.current = true; buzz(); toggle(d.id) }, 500) }} onPointerUp={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)} onPointerCancel={() => clearTimeout(hold.current)} onContextMenu={e => e.preventDefault()}
            onClick={() => { if (held.current) { held.current = false; return } sel ? toggle(d.id) : go(`/d/${d.id}`) }}>
            <span class={`thumb ${d.pageIds.length > 1 ? 'many' : ''}`}><span class="leaf" data-hero={p0?.id}>{p0 && <Pic id={p0.id} kind="thumb" rev={p0.rev} alt="" />}{ps.some(p => p!.ocr === 'running') && <i class="scanline" />}</span>{on && <i class="tick"><Check size={18} strokeWidth={3} /></i>}</span>
            <span class="meta"><b>{q.trim() ? mark(d.title) : d.title}</b>{sn && <em>{mark(sn)}</em>}<small class="facts"><span>{d.pageIds.length === 1 ? t('page1') : t('pages', { n: d.pageIds.length })}</span><span>{ps.some(p => p!.ocr === 'pending' || p!.ocr === 'running') ? t('reading') : date(sort === 'created' ? d.createdAt : d.updatedAt)}</span></small>{!!d.tags.length && <small class="tg">{d.tags.map(x => <span>{x}</span>)}</small>}</span>
          </button></li>
        })}</ul>
          : q.trim() ? <Empty title={t('noResult', { q: q.trim() })} body={t('noResultBody')} /> : folderId ? <Empty title={t('emptyFolder')} body={t('emptyFolderBody')} art /> : !live.docs.length ? <Empty title={t('emptyTitle')} body={t('emptyBody')} art /> : null}
    </main>
    {cap.inputs}{pdf.ui}
    {dlg === 'tools' && <ToolSheet onClose={() => setDlg('')} onPdf={pdf.pick} />}
    {sel ? <nav class="dock"><Btn icon={FolderInput} disabled={!picked.length} onClick={() => setDlg('move')}>{t('move')}</Btn><Btn icon={Merge} disabled={picked.length < 2} onClick={() => setDlg('merge')}>{t('merge')}</Btn><Btn icon={Trash2} disabled={!picked.length} onClick={remove}>{t('del')}</Btn></nav>
      : <nav class="dock"><Btn icon={Images} disabled={cap.busy} onClick={cap.pick}>{t('gallery')}</Btn><Btn icon={Camera} kind="primary" class="fab" disabled={cap.busy} onClick={cap.scan}>{t('scan')}</Btn><Btn icon={Wrench} disabled={cap.busy || pdf.busy} onClick={() => setDlg('tools')}>{t('tools')}</Btn></nav>}
    {dlg === 'folder' && <Prompt title={t('newFolder')} label={t('folderName')} action={t('create')} onClose={() => setDlg('')} onYes={n => void addFolder(n).catch(oops)} />}
    {dlg === 'sort' && <Sheet title={t('sort')} onClose={() => setDlg('')}><Choice label={t('sort')} value={sort} options={[['updated', t('updated')], ['created', t('created')], ['title', t('byTitle')]]} onPick={v => setSetting({ sort: v })} /><Choice label={t('viewAs')} value={settings.value.view} options={[['grid', t('asGrid')], ['list', t('asList')]]} onPick={view => setSetting({ view })} /></Sheet>}
    {dlg === 'move' && <Sheet title={t('move')} onClose={() => setDlg('')}><div class="menu">
      {[{ id: null as string | null, name: t('noFolder') }, ...live?.folders ?? []].map(f => <button type="button" onClick={() => { setDlg(''); act(Promise.all(picked.map(i => patchDoc(i, () => ({ folderId: f.id }), false)))) }}><FolderIcon size={20} aria-hidden="true" />{f.name}</button>)}</div></Sheet>}
    {dlg === 'merge' && <Confirm danger={false} title={t('mergeQ', { n: picked.length })} body={t('mergeBody', { t: first?.title ?? '' })} action={t('merge')} onClose={() => setDlg('')} onYes={() => act(merge(picked))} />}
    {dlg === 'more' && <Sheet title={folder?.name ?? ''} onClose={() => setDlg('')}><div class="menu"><button type="button" onClick={() => setDlg('rename')}>{t('rename')}</button><button type="button" class="dng" onClick={() => setDlg('delFolder')}>{t('delFolder')}</button></div></Sheet>}
    {dlg === 'rename' && folder && <Prompt title={t('rename')} label={t('folderName')} value={folder.name} action={t('save')} onClose={() => setDlg('')} onYes={n => void renameFolder(folder, n).catch(oops)} />}
    {dlg === 'delFolder' && folder && <Confirm title={t('delFolder')} body={t('delFolderBody')} action={t('del')} onClose={() => setDlg('')} onYes={() => { go('/'); deleteFolder(folder.id).catch(oops) }} />}
  </>
}
