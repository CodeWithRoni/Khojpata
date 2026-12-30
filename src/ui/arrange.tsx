import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Check, CopyPlus, GripHorizontal, Palette, RotateCw, Trash2 } from 'lucide-preact'
import { copyPages, deletePages, editAll, getDoc, getPages, patchDoc } from '../lib/db.ts'
import type { Filter } from '../lib/pixels.ts'
import { settings } from '../lib/settings.ts'
import { t } from '../lib/i18n.ts'
import { Bar, Btn, Choice, Confirm, Pic, Sheet, Slide, go, leave, oops, toast, useLive } from './kit.tsx'
import { buzz } from '../lib/native.ts'
import { calm, EASE, useFlip } from './motion.ts'
import { Gone } from './doc.tsx'

export function ArrangeView({ id }: { id: string }) {
  const live = useLive(async () => { const d = await getDoc(id); return d && !d.deletedAt ? { d, pages: await getPages(d) } : null }, [id])
  const [order, setOrder] = useState<string[]>([]), [sel, setSel] = useState<string[]>([]), [drag, setDrag] = useState<string | null>(null), [busy, setBusy] = useState(''), [dlg, setDlg] = useState<'' | 'look' | 'del'>('')
  const [look, setLook] = useState<{ filter: Filter; bright: number; contrast: number }>({ filter: 'magic', bright: 0, contrast: 0 })
  const cur = useRef(order); cur.current = order; const scroll = useRef(0), list = useRef<HTMLOListElement>(null), at = useRef<[number, number]>([0, 0])
  useFlip(list, order.join(), drag)
  // তোলা পাতাটা আঙুলের নিচে থাকে, বাকিগুলো সরে জায়গা দেয়
  const float = () => { const e = drag && list.current?.querySelector<HTMLElement>(`[data-k="${drag}"]`); if (!e) return; const r = list.current!.getBoundingClientRect(); e.style.transform = `translate(${at.current[0] - r.left - e.offsetLeft + list.current!.offsetLeft - e.offsetWidth / 2}px,${at.current[1] - r.top - e.offsetTop + list.current!.offsetTop - e.offsetHeight + 24}px) scale(1.05)` }
  useLayoutEffect(float)
  useEffect(() => { if (live?.v && !drag) setOrder(live.v.d.pageIds) }, [live])
  if (!live) return <><Bar title={t('arrange')} back={() => leave(`/d/${id}`)} /><main data-wait /></>
  if (!live.v) return <Gone />
  const { d, pages } = live.v, by = new Map(pages.map(p => [p.id, p])), ids = order.filter(i => sel.includes(i)), n = ids.length
  const save = (o: string[]) => void patchDoc(id, c => c.pageIds.length === o.length && c.pageIds.every(x => o.includes(x)) ? { pageIds: o } : {}).catch(oops)
  const place = (a: string, j: number) => setOrder(o => { const i = o.indexOf(a); if (i < 0 || j < 0 || j >= o.length || i === j) return o; const r = o.filter(x => x !== a); r.splice(j, 0, a); return r })
  const move = (e: PointerEvent) => {
    if (!drag) return
    at.current = [e.clientX, e.clientY]; const o = list.current!, r = o.getBoundingClientRect(), x = e.clientX - r.left + o.offsetLeft, y = e.clientY - r.top + o.offsetTop
    const hit = [...o.children].find(c => { const l = c as HTMLElement; return x >= l.offsetLeft && x <= l.offsetLeft + l.offsetWidth && y >= l.offsetTop && y <= l.offsetTop + l.offsetHeight }) as HTMLElement | undefined
    if (hit && hit.dataset.k !== drag) { place(drag, cur.current.indexOf(hit.dataset.k!)); buzz() } else float()
    const edge = e.clientY < 110 ? -14 : e.clientY > innerHeight - 150 ? 14 : 0; clearInterval(scroll.current); if (edge) scroll.current = window.setInterval(() => scrollBy(0, edge), 16)
  }
  const drop = () => { clearInterval(scroll.current); if (drag) { const e = list.current?.querySelector<HTMLElement>(`[data-k="${drag}"]`); if (e) { const from = e.style.transform; e.style.transform = ''; if (from && !calm()) e.animate([{ transform: from }, { transform: 'none' }], { duration: 260, easing: EASE }) } setDrag(null); save(cur.current) } }
  const key = (p: string, i: number, e: KeyboardEvent) => { const j = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : -1; if (j < 0 || j >= order.length) return; e.preventDefault(); const o = order.filter(x => x !== p); o.splice(j, 0, p); setOrder(o); save(o); const h = e.currentTarget as HTMLElement; requestAnimationFrame(() => h.focus()) }
  const run = async (f: () => Promise<unknown>) => { if (busy) return; setBusy(t('working', { n: 1, m: n })); try { await f() } catch { oops() } finally { setBusy('') } }
  const each = (f: Parameters<typeof editAll>[1]) => run(() => editAll(ids, f, settings.value.autoOcr, k => setBusy(t('working', { n: k, m: n }))))
  return <><Bar title={n ? t('selected', { n }) : t('arrange')} back={() => leave(`/d/${id}`)}><Btn disabled={!!busy} onClick={() => setSel(n === order.length ? [] : order)}>{t(n === order.length ? 'none' : 'all')}</Btn></Bar>
    <main><p class="muted pad">{t('arrangeHint')}</p><ol class="grid" ref={list} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop}>{order.map((x, i) => { const p = by.get(x); return p && <li key={x} data-k={x} class={drag === x ? 'drag' : ''}>
      <button type="button" class="pick" aria-pressed={sel.includes(x)} aria-label={t('page', { n: i + 1 })} disabled={!!busy} onClick={() => setSel(s => s.includes(x) ? s.filter(y => y !== x) : [...s, x])}><Pic id={x} kind="thumb" rev={p.rev} alt="" />{sel.includes(x) && <i class="tick"><Check size={18} strokeWidth={3} /></i>}</button>
      <button type="button" class="grip" aria-label={t('handle', { n: i + 1 })} disabled={!!busy} onKeyDown={e => key(x, i, e)} onPointerDown={e => { e.preventDefault(); e.currentTarget.focus(); (e.currentTarget.closest('ol') as HTMLElement).setPointerCapture(e.pointerId); at.current = [e.clientX, e.clientY]; buzz(); setDrag(x) }}><b>{t('page', { n: i + 1 })}</b><GripHorizontal size={20} aria-hidden="true" /></button></li> })}</ol></main>
    {busy && <div class="busy" role="status"><i /><span>{busy}</span></div>}
    <nav class="dock"><Btn icon={Palette} disabled={!n || !!busy} onClick={() => setDlg('look')}>{t('look')}</Btn><Btn icon={RotateCw} disabled={!n || !!busy} onClick={() => each(p => ({ rotation: (p.rotation + 90) % 360 }))}>{t('rotate')}</Btn><Btn icon={CopyPlus} disabled={!n || !!busy} onClick={() => run(async () => { const k = await copyPages(ids, t('partTitle', { t: d.title }), d.folderId); go(`/d/${k}`); toast(t('separated', { n })) })}>{t('separate')}</Btn><Btn icon={Trash2} disabled={!n || n === order.length || !!busy} onClick={() => setDlg('del')}>{t('del')}</Btn></nav>
    {dlg === 'look' && <Sheet title={t('lookFor', { n })} onClose={() => setDlg('')}><Choice label={t('look')} value={look.filter} options={(['original', 'magic', 'lighten', 'bw', 'gray'] as const).map(f => [f, t(f)])} onPick={filter => setLook({ ...look, filter })} />
      <Slide label={t('bright')} value={look.bright} onChange={bright => setLook({ ...look, bright })} /><Slide label={t('contrast')} value={look.contrast} onChange={contrast => setLook({ ...look, contrast })} />
      <div class="row end"><Btn onClick={() => setDlg('')}>{t('cancel')}</Btn><Btn kind="primary" onClick={() => { setDlg(''); void each(() => look) }}>{t('apply')}</Btn></div></Sheet>}
    {dlg === 'del' && <Confirm title={t('delPagesQ', { n })} body={t('delPagesBody')} action={t('del')} onClose={() => setDlg('')} onYes={() => run(async () => { await deletePages(id, ids); setSel([]) })} />}</>
}
