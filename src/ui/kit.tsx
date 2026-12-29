import { type ComponentChildren, type JSX } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { getBlob, onChange, type Kind } from '../lib/db.ts'
import { t, type Key } from '../lib/i18n.ts'

/** ডেটা বদলালে নিজে থেকে আবার পড়ে। undefined = এখনো আসেনি। */
export function useLive<T>(f: () => Promise<T>, deps: unknown[]) {
  const [v, set] = useState<{ v: T } | undefined>()
  useEffect(() => { let on = true, run = 0; const go = () => { const r = ++run; f().then(x => on && r === run && set({ v: x })) }; set(undefined); go(); const off = onChange(go); return () => { on = false; off() } }, deps)
  return v
}
export function Pic({ id, kind, rev, alt }: { id: string; kind: Kind; rev: number; alt: string }) {
  const [u, set] = useState<string>()
  useEffect(() => { let url = '', on = true; getBlob(id, kind).then(b => { if (b && on) set(url = URL.createObjectURL(b)) }); return () => { on = false; if (url) URL.revokeObjectURL(url) } }, [id, kind, rev])
  return u ? <img src={u} alt={alt} draggable={false} /> : <span class="ph" aria-hidden="true" />
}
type BtnProps = JSX.IntrinsicElements['button'] & { icon?: any; kind?: 'primary' | 'plain' | 'danger'; label?: string }
export const Btn = ({ icon: I, kind = 'plain', label, children, class: c, ...p }: BtnProps) =>
  <button type="button" class={`btn ${kind} ${children ? '' : 'icon'} ${c ?? ''}`} aria-label={label} title={children ? undefined : label} {...p}>{I && <I size={22} aria-hidden="true" />}{children && <span>{children}</span>}</button>

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const r = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = r.current!; d.showModal(); return () => d.close() }, [])
  return <dialog ref={r} aria-label={title} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === r.current) onClose() }}><div class="sheet"><h2>{title}</h2>{children}</div></dialog>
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
  <fieldset class="choice"><legend>{label}</legend><div>{options.map(([v, n]) => <label key={v}><input type="radio" name={label} checked={v === value} onChange={() => onPick(v)} /><span>{n}</span></label>)}</div></fieldset>
export const Slide = ({ label, value, min = -50, max = 50, step = 1, onChange }: { label: string; value: number; min?: number; max?: number; step?: number; onChange: (v: number) => void }) =>
  <label class="slide"><span>{label}</span><input type="range" min={min} max={max} step={step} value={value} onInput={e => onChange(+e.currentTarget.value)} /></label>
export const Switch = ({ label, hint, on, disabled, onChange }: { label: string; hint?: string; on: boolean; disabled?: boolean; onChange: (v: boolean) => void }) =>
  <label class="switch"><span><b>{label}</b>{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={on} disabled={disabled} onChange={e => { const v = e.currentTarget.checked; e.currentTarget.checked = on; onChange(v) }} /></label>
export const Empty = ({ title, body, children }: { title: string; body?: string; children?: ComponentChildren }) => <div class="empty"><h2>{title}</h2>{body && <p>{body}</p>}{children}</div>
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
  return <div class="toasts" role="status">{m && <div><span>{m.msg}</span>{m.action && <button type="button" onClick={() => { set(null); m.run?.() }}>{m.action}</button>}</div>}</div>
}
export const go = (p: string) => { location.hash = p }
export const leave = (p = '/') => { history.length > 1 ? history.back() : go(p) }
export type { Key }
