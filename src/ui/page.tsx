import { useEffect, useRef, useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { ChevronLeft, ChevronRight, Crop, PenLine, RefreshCw, RotateCw } from 'lucide-preact'
import { editPage, getDoc, getPage, replacePage } from '../lib/db.ts'
import { buzz } from '../lib/native.ts'
import { settings } from '../lib/settings.ts'
import { t } from '../lib/i18n.ts'
import { Bar, Btn, Confirm, Pic, Tabs, go, leave, oops, swapTo, useLive } from './kit.tsx'
import { calm, EASE } from './motion.ts'
import { useCapture } from './capture.tsx'
import { Gone, TextPane } from './doc.tsx'

/** দুই আঙুলে বা দুইবার চেপে বড় করা, টেনে দেখা, পাশে টেনে আগের-পরের পাতা। */
function Viewer({ id, onSwipe, children }: { id: string; onSwipe: (d: 1 | -1) => boolean; children: ComponentChildren }) {
  const el = useRef<HTMLDivElement>(null), s = useRef({ k: 1, x: 0, y: 0 }), pts = useRef(new Map<number, [number, number]>()), g = useRef({ d: 0, x: 0, y: 0, k: 1, sx: 0, sy: 0, tap: 0 })
  const put = (smooth = false) => {
    const e = el.current!, v = s.current, r = e.offsetWidth, h = e.offsetHeight
    if (v.k <= 1.02 && !pts.current.size) Object.assign(v, { k: 1, x: 0, y: 0 })
    if (v.k > 1) { v.x = Math.min(0, Math.max(r - r * v.k, v.x)); v.y = Math.min(0, Math.max(h - h * v.k, v.y)) }
    e.style.transition = smooth && !calm() ? `transform 260ms ${EASE}` : 'none'; e.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.k})`; e.parentElement!.style.touchAction = v.k > 1 ? 'none' : 'pan-y'
  }
  const zoom = (k: number, cx: number, cy: number) => { const v = s.current, r = el.current!.parentElement!.getBoundingClientRect(), n = Math.min(5, Math.max(1, k)), px = cx - r.left, py = cy - r.top; v.x = px - (px - v.x) * n / v.k; v.y = py - (py - v.y) * n / v.k; v.k = n }
  const begin = () => { const p = [...pts.current.values()], a = g.current, v = s.current; a.x = p.reduce((q, z) => q + z[0], 0) / p.length; a.y = p.reduce((q, z) => q + z[1], 0) / p.length; a.d = p.length > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0; a.k = v.k; a.sx = v.x; a.sy = v.y }
  const move = (e: PointerEvent) => {
    if (!pts.current.has(e.pointerId)) return; pts.current.set(e.pointerId, [e.clientX, e.clientY]); const p = [...pts.current.values()], v = s.current, a = g.current
    if (p.length > 1) zoom(a.k * Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) / (a.d || 1), a.x, a.y)
    else if (v.k > 1) { v.x = a.sx + p[0][0] - a.x; v.y = a.sy + p[0][1] - a.y } else v.x = (p[0][0] - a.x) * 0.85
    put()
  }
  const up = (e: PointerEvent) => {
    if (!pts.current.delete(e.pointerId)) return; const v = s.current, a = g.current
    if (pts.current.size) return begin()
    const dx = e.clientX - a.x, still = Math.hypot(dx, e.clientY - a.y) < 8
    if (e.type === 'pointerup' && still && !a.d) { if (e.timeStamp - a.tap < 300) { v.k > 1 ? Object.assign(v, { k: 1, x: 0, y: 0 }) : zoom(2.5, e.clientX, e.clientY); a.tap = 0; return put(true) } a.tap = e.timeStamp }
    if (e.type === 'pointerup' && v.k === 1 && Math.abs(dx) > 64 && onSwipe(dx < 0 ? 1 : -1)) return
    put(true)
  }
  return <div class="viewer" data-hero={id} onPointerDown={e => { if (e.pointerType === 'mouse') e.preventDefault(); pts.current.set(e.pointerId, [e.clientX, e.clientY]); begin() }} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={up}><div ref={el}>{children}</div></div>
}

export function PageView({ docId, id, tab }: { docId: string; id: string; tab: 'p' | 't' }) {
  const live = useLive(async () => { const d = await getDoc(docId), p = await getPage(id); return d && p && !d.deletedAt ? { d, p } : null }, [docId, id]), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), pic = useRef<HTMLDivElement>(null), spin = useRef<Animation | null>(null)
  const cap = useCapture(null, null, { limit: 1, onImages: ([b], cropped) => replacePage(id, b, !cropped, settings.value.autoOcr) })
  useEffect(() => { spin.current?.cancel(); spin.current = null }, [live?.v?.p.rev])
  if (!live) return <><Bar title="" back={() => leave(`/d/${docId}`)} /><main data-wait /></>
  if (!live.v) return <Gone />
  const { d, p } = live.v, i = d.pageIds.indexOf(id), n = d.pageIds.length, to = (j: number) => { if (j < 0 || j >= n) return false; swapTo(`/d/${docId}/${tab}/${d.pageIds[j]}`, j > i ? 'next' : 'prev'); return true }
  // আঙুল তোলার সাথে সাথে পাতা ঘোরে; আসল ছবি তৈরি হয় পেছনে
  const turn = async () => { if (busy) return; setBusy(true); buzz(); const e = pic.current; if (e && !calm()) spin.current = e.animate([{ transform: 'none' }, { transform: `rotate(90deg) scale(${Math.min(1, e.offsetWidth / e.offsetHeight)})` }], { duration: 300, easing: EASE, fill: 'forwards' }); try { await editPage(id, q => ({ rotation: (q.rotation + 90) % 360 }), settings.value.autoOcr) } catch { spin.current?.cancel(); oops() } finally { setBusy(false) } }
  return <><Bar title={t('page', { n: i + 1 })} back={() => leave(`/d/${docId}`)}>{n > 1 && <><Btn icon={ChevronLeft} label={t('prev')} disabled={i <= 0} onClick={() => to(i - 1)} /><Btn icon={ChevronRight} label={t('next')} disabled={i >= n - 1} onClick={() => to(i + 1)} /></>}</Bar>
    <Tabs value={tab} items={[['p', t('image')], ['t', t('text')]]} onPick={k => swapTo(`/d/${docId}/${k}/${id}`)} />
    {tab === 't' ? <TextPane key={id} id={id} /> : <><main class="one"><Viewer id={id} onSwipe={k => to(i + k)}><div ref={pic}><Pic id={id} kind="view" rev={p.rev} alt={t('page', { n: i + 1 })} /></div></Viewer></main>{cap.inputs}
      <nav class="dock"><Btn icon={Crop} disabled={cap.busy} onClick={() => go(`/d/${docId}/e/${id}`)}>{t('cropLook')}</Btn><Btn icon={PenLine} disabled={cap.busy} onClick={() => go(`/d/${docId}/m/${id}`)}>{t('write')}</Btn><Btn icon={RotateCw} disabled={busy || cap.busy} onClick={turn}>{t('rotate')}</Btn><Btn icon={RefreshCw} disabled={cap.busy} onClick={() => setAsk(true)}>{t('retakePage')}</Btn></nav></>}
    {ask && <Confirm danger={false} title={t('retakeQ')} body={t('retakeBody')} action={t('doRetake')} onClose={() => setAsk(false)} onYes={() => void cap.scan()} />}</>
}
