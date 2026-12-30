import { useEffect, useRef, useState } from 'preact/hooks'
import { EyeOff, Highlighter, Minus, Move, Pen, PenLine, Plus, RotateCw, Square, Trash2, Type, Undo2 } from 'lucide-preact'
import { addSig, deleteSig, editPage, getBlob, getPage, listSigs } from '../lib/db.ts'
import { inkOnly, render, trimInk } from '../lib/image.ts'
import { centre, drawMarks, extent, prepare, shift, spin, zoom, type Mark } from '../lib/marks.ts'
import type { Pt } from '../lib/pixels.ts'
import { buzz } from '../lib/native.ts'
import { settings } from '../lib/settings.ts'
import { date, t } from '../lib/i18n.ts'
import { Bar, Btn, Choice, Confirm, Sheet, leave, oops, toast, useLive } from './kit.tsx'
import { Gone } from './doc.tsx'

type Tool = 'move' | 'pen' | 'hl' | 'hide'
const INK = { black: '#14171c', blue: '#1f3fae', red: '#b92c2c' }
type Ink = keyof typeof INK
const inks = (): [Ink, string][] => (['black', 'blue', 'red'] as const).map(k => [k, t(k)])

export function MarkView({ docId, id }: { docId: string; id: string }) {
  const [base, setBase] = useState<ImageBitmap | null | undefined>(), [marks, setMarks] = useState<Mark[]>([]), past = useRef<Mark[][]>([]), [sel, setSel] = useState(-1), [tool, setTool] = useState<Tool>('move')
  const [ink, setInk] = useState<Ink>('black'), [thick, setThick] = useState(false), [dlg, setDlg] = useState<'' | 'text' | 'sign' | 'leave'>(''), [busy, setBusy] = useState(false)
  const cv = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), act = useRef<{ kind: 'draw' | 'drag' | 'grab'; at: Pt; m?: Mark } | null>(null), [live, setLive] = useState<Mark | null>(null), [, tick] = useState(0)
  useEffect(() => { let on = true; (async () => { const p = await getPage(id), o = await getBlob(id, 'orig'); if (!p || !o) return on && setBase(null); await prepare(p.marks ?? []); const b = await createImageBitmap((await render(o, p, 1400)).blob); if (on) { setMarks(p.marks ?? []); setBase(b) } })().catch(() => on && setBase(null)); return () => { on = false } }, [id])
  const all = live && act.current?.kind === 'draw' ? [...marks, live] : marks
  useEffect(() => { const c = cv.current; if (!c || !base) return; let on = true; prepare(all).then(() => { if (!on) return; c.width = base.width; c.height = base.height; const x = c.getContext('2d')!; x.drawImage(base, 0, 0); drawMarks(x, all, c.width, c.height); tick(n => n + 1) }); return () => { on = false } }, [base, marks, live])
  if (base === null) return <Gone />
  const push = (m: Mark[]) => { past.current.push(marks); setMarks(m) }
  const add = (m: Mark) => { push([...marks, m]); setTool('move'); setSel(marks.length) }
  const swap = (i: number, m: Mark, keep = false) => { const n = marks.map((x, j) => j === i ? m : x); keep ? setMarks(n) : push(n) }
  const pos = (e: PointerEvent): Pt => { const r = box.current!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] }
  const hideAt = ([a, b]: Pt, [c, d]: Pt): Mark => { const x0 = Math.min(a, c), x1 = Math.max(a, c), y0 = Math.min(b, d), y1 = Math.max(b, d); return { t: 'hide', pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] } }
  const down = (e: PointerEvent) => { if (tool === 'move') return setSel(-1); e.preventDefault(); box.current!.setPointerCapture(e.pointerId); const p = pos(e); act.current = { kind: 'draw', at: p }; setLive(tool === 'hide' ? hideAt(p, p) : { t: 'pen', pts: [p], color: tool === 'hl' ? '#ffd400' : INK[ink], size: (tool === 'hl' ? 0.028 : 0.0035) * (thick ? 2.2 : 1), hl: tool === 'hl' }) }
  const grab = (i: number, kind: 'drag' | 'grab') => (e: PointerEvent) => { e.preventDefault(); e.stopPropagation(); (e.currentTarget as HTMLElement).focus?.(); setSel(i); past.current.push(marks); box.current!.setPointerCapture(e.pointerId); act.current = { kind, at: pos(e), m: marks[i] } }
  const move = (e: PointerEvent) => {
    const a = act.current; if (!a) return; const p = pos(e)
    if (a.kind === 'draw') return setLive(l => !l || !('pts' in l) ? l : l.t === 'hide' ? hideAt(a.at, p) : { ...l, pts: [...l.pts, p] })
    if (a.kind === 'drag') return swap(sel, shift(a.m!, p[0] - a.at[0], p[1] - a.at[1]), true)
    const r = box.current!.getBoundingClientRect(), c = centre(a.m!), v = (q: Pt) => [(q[0] - c[0]) * r.width, (q[1] - c[1]) * r.height], [ax, ay] = v(a.at), [bx, by] = v(p)
    swap(sel, spin(zoom(a.m!, Math.max(0.1, Math.hypot(bx, by) / Math.max(4, Math.hypot(ax, ay)))), (Math.atan2(by, bx) - Math.atan2(ay, ax)) * 180 / Math.PI), true)
  }
  const up = () => { const a = act.current; act.current = null; if (a?.kind === 'draw' && live && 'pts' in live) { const tiny = live.t === 'hide' && (Math.abs(live.pts[2][0] - live.pts[0][0]) < 0.01 || Math.abs(live.pts[2][1] - live.pts[0][1]) < 0.004); if (!tiny) push([...marks, live]) } setLive(null) }
  const key = (i: number, e: KeyboardEvent) => {
    const m = marks[i], s = e.shiftKey ? 0.05 : 0.01, d = ({ ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] } as Record<string, number[]>)[e.key]
    const n = d ? shift(m, d[0], d[1]) : e.key === '+' || e.key === '=' ? zoom(m, 1.1) : e.key === '-' ? zoom(m, 1 / 1.1) : null
    if (n) { e.preventDefault(); setSel(i); swap(i, n) } else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); drop(i) }
  }
  const drop = (i: number) => { push(marks.filter((_, j) => j !== i)); setSel(-1) }
  const undo = () => { const p = past.current.pop(); if (p) { setMarks(p); setSel(-1) } tick(n => n + 1) }
  const save = async () => { if (busy) return; setBusy(true); try { await editPage(id, { marks }, settings.value.autoOcr); buzz(); leave(`/d/${docId}/p/${id}`) } catch { oops(); setBusy(false) } }
  const back = () => past.current.length ? setDlg('leave') : leave(`/d/${docId}/p/${id}`), W = base?.width ?? 1, H = base?.height ?? 1, x = cv.current?.getContext('2d'), s = marks[sel]
  const frame = (m: Mark) => { if (m.t === 'hide') { const a = m.pts.map(p => p[0]), b = m.pts.map(p => p[1]), x0 = Math.min(...a), y0 = Math.min(...b); return { left: x0, top: y0, w: Math.max(...a) - x0, h: Math.max(...b) - y0, rot: 0 } } if (m.t === 'pen' || !x) return null; const [w, h] = extent(x, m, W); return { left: m.x - w / W / 2, top: m.y - h / H / 2, w: w / W, h: h / H, rot: m.rot } }
  const T = ({ k, icon, label }: { k: Tool; icon: any; label: string }) => <Btn icon={icon} aria-pressed={tool === k} onClick={() => { setTool(k); setSel(-1) }}>{label}</Btn>
  return <><Bar title={t('write')} back={back}><Btn icon={Undo2} label={t('undoStep')} disabled={!past.current.length || busy} onClick={undo} /><Btn kind="primary" disabled={busy || !base || !past.current.length} onClick={save}>{t('save')}</Btn></Bar>
    <main class="edit marking" data-wait={base ? undefined : ''}><div class="stage"><div class={`paper ${tool === 'move' ? '' : 'drawing'}`} ref={box} data-hero={id} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}><canvas ref={cv} role="img" aria-label={t('image')} />
      {base && marks.map((m, i) => { const f = frame(m); return f && <button type="button" key={i} class={`mk ${sel === i ? 'on' : ''}`} style={{ left: `${f.left * 100}%`, top: `${f.top * 100}%`, width: `${f.w * 100}%`, height: `${f.h * 100}%`, transform: `rotate(${f.rot}deg)` }} aria-label={t('itemKeys', { t: m.t === 'text' ? m.text : t(m.t === 'hide' ? 'boxOn' : 'sigOn') })} onKeyDown={e => key(i, e)} onFocus={() => setSel(i)} onPointerDown={grab(i, 'drag')}>{sel === i && <span class="knob" onPointerDown={grab(i, 'grab')} />}</button> })}</div></div>
      <div class="opts">{s && tool === 'move' ? <><Btn icon={Minus} onClick={() => swap(sel, zoom(s, 1 / 1.15))}>{t('smaller')}</Btn><Btn icon={Plus} onClick={() => swap(sel, zoom(s, 1.15))}>{t('bigger')}</Btn>{s.t !== 'hide' && <Btn icon={RotateCw} onClick={() => swap(sel, spin(s, 15))}>{t('rotate')}</Btn>}<Btn icon={Trash2} onClick={() => drop(sel)}>{t('del')}</Btn></>
        : tool === 'hide' ? <><p class="muted">{t('hideHint')}</p><Btn icon={Square} onClick={() => add(hideAt([0.3, 0.46], [0.7, 0.54]))}>{t('addBox')}</Btn></>
          : tool === 'pen' || tool === 'hl' ? <>{tool === 'pen' && <Choice label={t('colour')} value={ink} options={inks()} onPick={setInk} />}<Choice label={t(tool === 'pen' ? 'tPen' : 'tHl')} value={thick ? 'b' : 'a'} options={[['a', t('thin')], ['b', t('thick')]]} onPick={v => setThick(v === 'b')} /></> : null}</div></main>
    <nav class="dock six"><T k="move" icon={Move} label={t('tMove')} /><Btn icon={Type} onClick={() => setDlg('text')}>{t('tText')}</Btn><Btn icon={PenLine} onClick={() => setDlg('sign')}>{t('tSign')}</Btn><T k="pen" icon={Pen} label={t('tPen')} /><T k="hl" icon={Highlighter} label={t('tHl')} /><T k="hide" icon={EyeOff} label={t('tHide')} /></nav>
    {dlg === 'text' && <TextSheet onClose={() => setDlg('')} onPut={(text, k) => { setDlg(''); add({ t: 'text', x: 0.5, y: 0.5, size: 0.034, rot: 0, text, color: INK[k] }) }} />}
    {dlg === 'sign' && <SignSheet onClose={() => setDlg('')} onPut={g => { setDlg(''); add({ t: 'img', x: 0.5, y: 0.6, w: 0.32, rot: 0, ...g }) }} />}
    {dlg === 'leave' && <Confirm title={t('unsaved')} body={t('unsavedBody')} action={t('discard')} onClose={() => setDlg('')} onYes={() => leave(`/d/${docId}/p/${id}`)} />}</>
}

function TextSheet({ onPut, onClose }: { onPut: (s: string, k: Ink) => void; onClose: () => void }) {
  const [v, set] = useState(''), [k, setK] = useState<Ink>('black')
  return <Sheet title={t('tText')} onClose={onClose}><label class="field"><span>{t('textPrompt')}</span><textarea class="short" rows={2} maxLength={300} value={v} onInput={e => set(e.currentTarget.value)} /></label>
    <div><button type="button" class="chip" onClick={() => set((v ? v + ' ' : '') + date(Date.now()))}>{t('today')}</button></div><Choice label={t('colour')} value={k} options={inks()} onPick={setK} />
    <div class="row end"><Btn onClick={onClose}>{t('cancel')}</Btn><Btn kind="primary" disabled={!v.trim()} onClick={() => onPut(v.normalize('NFC').trim(), k)}>{t('put')}</Btn></div></Sheet>
}

function SignSheet({ onPut, onClose }: { onPut: (g: { src: string; ar: number }) => void; onClose: () => void }) {
  const live = useLive(listSigs, [])?.v, [pad, setPad] = useState(false), [has, setHas] = useState(false), cv = useRef<HTMLCanvasElement>(null), last = useRef<Pt | null>(null), file = useRef<HTMLInputElement>(null)
  const keep = async (g: { src: string; ar: number } | null) => { if (!g) return toast(t('sigNone')); const { src, ar } = await addSig(g); onPut({ src, ar }) }
  const at = (e: PointerEvent): Pt => { const c = cv.current!, r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height] }
  const line = (e: PointerEvent) => { if (!last.current) return; const x = cv.current!.getContext('2d')!, p = at(e); x.strokeStyle = INK.black; x.lineWidth = 7; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(...last.current); x.lineTo(...p); x.stroke(); last.current = p; setHas(true) }
  if (pad) return <Sheet title={t('sigPad')} onClose={onClose}><canvas ref={cv} class="pad-ink" width={900} height={420} role="img" aria-label={t('sigPad')} onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); last.current = at(e) }} onPointerMove={line} onPointerUp={() => { last.current = null }} />
    <div class="row end"><Btn onClick={() => { cv.current!.width = 900; setHas(false) }}>{t('clear')}</Btn><Btn kind="primary" disabled={!has} onClick={() => void keep(trimInk(cv.current!.getContext('2d')!.getImageData(0, 0, 900, 420))).catch(oops)}>{t('put')}</Btn></div></Sheet>
  return <Sheet title={t('sigs')} onClose={onClose}>{!!live?.length && <ul class="sigs">{live.map(g => <li key={g.id}><button type="button" aria-label={t('useSig')} onClick={() => onPut({ src: g.src, ar: g.ar })}><img src={g.src} alt="" /></button><Btn icon={Trash2} label={t('delSig')} onClick={() => void deleteSig(g.id).catch(oops)} /></li>)}</ul>}
    <div class="row wrap"><Btn icon={PenLine} kind="primary" onClick={() => setPad(true)}>{t('newSig')}</Btn><Btn onClick={() => file.current?.click()}>{t('sigPhoto')}</Btn></div><p class="muted">{t('sigNote')}</p>
    <input ref={file} data-testid="sig-file" type="file" accept="image/*" hidden onChange={e => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) inkOnly(f).then(keep).catch(oops) }} /></Sheet>
}
