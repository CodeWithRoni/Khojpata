import { type ComponentChildren, type JSX } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { calm, EASE, sinkSheet } from './motion.ts'
export { go, leave, swapTo } from './motion.ts'
import { getBlob, onChange, type Kind } from '../lib/db.ts'
import { t, type Key } from '../lib/i18n.ts'

/** ডেটা বদলালে নিজে থেকে আবার পড়ে। undefined = এখনো আসেনি। */
export function useLive<T>(f: () => Promise<T>, deps: unknown[]) {
  const [v, set] = useState<{ v: T } | undefined>()
  useLayoutEffect(() => { let on = true, run = 0; const go = () => { const r = ++run; f().then(x => on && r === run && set({ v: x })) }; set(undefined); go(); const off = onChange(go); return () => { on = false; off() } }, deps)
  return v
}
/** খোলা ছবির ঠিকানা মনে রাখে, তাই ফিরে এলে সাথে সাথে দেখা যায়। বেশি জমলে পুরোনোগুলো ছাড়ে। */
const pics = new Map<string, { u: string; used: number }>(), MAX = { thumb: 160, view: 24, orig: 2 }
const keep = (k: string, kind: Kind) => { const e = pics.get(k)!; pics.delete(k); pics.set(k, e); let n = [...pics.keys()].filter(x => x.includes(`/${kind}/`)).length; for (const [x, v] of pics) { if (n <= MAX[kind]) break; if (!v.used && x !== k && x.includes(`/${kind}/`)) { URL.revokeObjectURL(v.u); pics.delete(x); n-- } } }
async function fetchPic(id: string, kind: Kind, k: string) {
  if (pics.has(k)) return true
  const b = await getBlob(id, kind); if (!b) return false
  const u = URL.createObjectURL(b), i = new Image(); i.src = u; await i.decode().catch(() => {})
  pics.has(k) ? URL.revokeObjectURL(u) : pics.set(k, { u, used: 0 }); keep(k, kind); return true
}
/** নতুন ছবি তৈরি না হওয়া পর্যন্ত আগেরটা থাকে, তাই ঝলকানি নেই। */
export function Pic({ id, kind, rev, alt }: { id: string; kind: Kind; rev: number; alt: string }) {
  const k = `${id}/${kind}/${rev}`, [at, set] = useState(pics.has(k) ? k : ''), box = useRef<HTMLImageElement>(null), old = useRef('')
  useLayoutEffect(() => { let on = true; if (pics.has(k)) set(k); else void fetchPic(id, kind, k).then(ok => { if (on && ok) set(k) }); return () => { on = false } }, [k])
  useLayoutEffect(() => { const e = pics.get(at); if (!e) return; e.used++; if (old.current !== at && at && !calm()) box.current?.animate([{ opacity: old.current ? 0.4 : 0 }, { opacity: 1 }], { duration: old.current ? 200 : 160, easing: EASE }); old.current = at; return () => { e.used-- } }, [at])
  const u = pics.get(at)?.u
  return u ? <img ref={box} src={u} alt={alt} draggable={false} /> : <span class="ph" data-wait={kind === 'thumb' ? undefined : ''} aria-hidden="true" />
}
type BtnProps = JSX.IntrinsicElements['button'] & { icon?: any; kind?: 'primary' | 'plain' | 'danger'; label?: string }
export const Btn = ({ icon: I, kind = 'plain', label, children, class: c, ...p }: BtnProps) =>
  <button type="button" class={`btn ${kind} ${children ? '' : 'icon'} ${c ?? ''}`} aria-label={label} title={children ? undefined : label} {...p}>{I && <I size={22} aria-hidden="true" />}{children && <span>{children}</span>}</button>

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const r = useRef<HTMLDialogElement>(null), drag = useRef<{ y: number; t: number } | null>(null)
  useLayoutEffect(() => { const d = r.current!; d.showModal(); return () => { sinkSheet(d); d.close() } }, [])
  const pull = (e: PointerEvent) => { if (drag.current) r.current!.style.transform = `translateY(${Math.max(0, e.clientY - drag.current.y)}px)` }
  const drop = (e: PointerEvent) => { const a = drag.current, d = r.current!; drag.current = null; if (!a) return; const dy = e.clientY - a.y; if (dy > 110 || (dy > 24 && dy / Math.max(1, e.timeStamp - a.t) > 0.5)) return onClose(); const from = d.style.transform; d.style.transform = ''; if (!calm() && dy > 0) d.animate([{ transform: from }, { transform: 'none' }], { duration: 260, easing: EASE }) }
  return <dialog ref={r} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === r.current) onClose() }}><div class="sheet">
    <div class="pull" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { y: e.clientY, t: e.timeStamp } }} onPointerMove={pull} onPointerUp={drop} onPointerCancel={drop}><h2>{title}</h2></div>{children}</div></dialog>
}
export function Confirm({ title, body, action, danger = true, onYes, onClose }: { title: string; body: string; action: string; danger?: boolean; onYes: () => void; onClose: () => void }) {
  return <Sheet title={title} onClose={onClose}><p>{body}</p><div class="row end"><Btn onClick={onClose}>{t('cancel')}</Btn><Btn kind={danger ? 'danger' : 'primary'} onClick={() => { onClose(); onYes() }}>{action}</Btn></div></Sheet>
}
export function Prompt({ title, label, value = '', action, onYes, onClose }: { title: string; label: string; value?: string; action: string; onYes: (v: string) => void; onClose: () => void }) {
  const [v, set] = useState(value)
  return <Sheet title={title} onClose={onClose}><form onSubmit={e => { e.preventDefault(); if (v.trim()) { onClose(); onYes(v.trim()) } }}>
    <label class="field"><span>{label}</span><input autofocus maxLength={120} value={v} onInput={e => set(e.currentTarget.value)} /></label>
    <div class="row end"><Btn onClick={onClose}>{t('cancel')}</Btn><Btn kind="primary" type="submit" disabled={!v.trim()}>{action}</Btn></div></form></Sheet>
}
export const Choice = <T extends string>({ label, value, options, onPick }: { label: string; value: T; options: [T, string][]; onPick: (v: T) => void }) =>
  <fieldset class={`choice ${options.length < 4 ? 'seg' : ''}`} style={{ '--n': options.length, '--i': options.findIndex(o => o[0] === value) }}><legend>{label}</legend><div>{options.map(([v, n]) => <label key={v}><input type="radio" name={label} checked={v === value} onChange={() => onPick(v)} /><span>{n}</span></label>)}</div></fieldset>
export const Slide = ({ label, value, min = -50, max = 50, step = 1, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; onChange: (v: number) => void }) =>
  <label class="slide"><span>{label}</span><input type="range" min={min} max={max} step={step} value={value} onInput={e => onChange(+e.currentTarget.value)} /></label>
export const Switch = ({ label, hint, on, disabled, onChange }: { label: string; hint?: string; on: boolean; disabled?: boolean; onChange: (v: boolean) => void }) =>
  <label class="switch"><span><b>{label}</b>{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={e => { const v = e.currentTarget.checked; e.currentTarget.checked = on; onChange(v) }} /></label>
const Papers = () => <svg class="papers" viewBox="0 0 200 150" aria-hidden="true"><g class="p1"><rect x="62" y="26" width="76" height="102" rx="5" /></g><g class="p2"><rect x="62" y="24" width="76" height="102" rx="5" /></g><g class="p3"><rect x="62" y="22" width="76" height="102" rx="5" /><path d="M74 42h34M74 56h52M74 70h46M74 98h40" /><path class="hit" d="M74 84h30" /></g></svg>
/** দুই-তিনটা tab, নিচের দাগ সরে সরে যায়। */
export const Tabs = <T extends string>({ value, items, disabled, onPick }: { value: T; items: [T, string][]; disabled?: boolean; onPick: (v: T) => void }) =>
  <div class="tabs" role="group" style={{ '--n': items.length, '--i': items.findIndex(x => x[0] === value) }}>{items.map(([k, n]) => <button type="button" key={k} aria-pressed={k === value} disabled={disabled} onClick={() => onPick(k)}>{n}</button>)}</div>
export const Empty = ({ title, body, art, children }: { title: string; body?: string; art?: boolean; children?: ComponentChildren }) => <div class="empty">{art && <Papers />}<h2>{title}</h2>{body && <p>{body}</p>}{children}</div>
export const Bar = ({ title, back, children }: { title: ComponentChildren; back?: () => void; children?: ComponentChildren }) => {
  return <header class="bar">{back && <Btn icon={BackIcon} label={t('back')} onClick={back} />}<h1>{title}</h1>{children}</header>
}
import { ArrowLeft as BackIcon } from 'lucide-preact'

interface Toast { msg: string; action?: string; run?: () => void }
let show: (t: Toast | null) => void = () => {}
export const toast = (msg: string, action?: string, run?: () => void) => show({ msg, action, run })
export const oops = () => toast(t('failed'))
export function Toasts() {
  const [m, set] = useState<Toast | null>(null); show = set
  useEffect(() => { if (m) { const i = setTimeout(() => set(null), m.action ? 8000 : 5000); return () => clearTimeout(i) } }, [m])
  return <div class="toasts" role="status">{m && <div key={m.msg}><span>{m.msg}</span>{m.action && <button type="button" onClick={() => { set(null); m.run?.() }}>{m.action}</button>}</div>}</div>
}
export type { Key }
