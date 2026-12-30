import { useEffect, useRef, useState } from 'preact/hooks'
import { RotateCw, Maximize, ScanSearch } from 'lucide-preact'
import { editPage, getBlob, getPage } from '../lib/db.ts'
import { decode, encode, findQuad, look, scaleJpeg, type Edit } from '../lib/image.ts'
import { applyFilter, FULL, isConvex, rotate, warp, type Filter, type Img, type Quad } from '../lib/pixels.ts'
import { buzz } from '../lib/native.ts'
import { settings } from '../lib/settings.ts'
import { t } from '../lib/i18n.ts'
import { Bar, Btn, Slide, Tabs, leave, oops, toast } from './kit.tsx'
import { Gone } from './doc.tsx'

const FILTERS: Filter[] = ['original', 'magic', 'lighten', 'bw', 'gray']
function useUrl(make: (() => Promise<Blob>) | null, deps: unknown[]) {
  const [u, set] = useState('')
  useEffect(() => { let on = true, url = ''; make?.().then(b => { if (on) set(url = URL.createObjectURL(b)) }, () => {}); return () => { on = false; if (url) setTimeout(() => URL.revokeObjectURL(url), 500) } }, deps)
  return u
}
const Chip = ({ base, f, on, pick }: { base: Img; f: Filter; on: boolean; pick: () => void }) => {
  const u = useUrl(() => encode(applyFilter(base, f), 0.7), [base, f])
  return <button type="button" class="fchip" aria-pressed={on} onClick={pick}>{u ? <img src={u} alt="" /> : <span class="ph" />}<span>{t(f)}</span></button>
}

export function EditView({ docId, id }: { docId: string; id: string }) {
  const [orig, setOrig] = useState<Blob | null | undefined>(), [e, setE] = useState<Edit>({ quad: FULL, rotation: 0, filter: 'original' }), [mode, setMode] = useState<'look' | 'crop'>('look'), [src, setSrc] = useState<Img | null>(null), [busy, setBusy] = useState(false)
  useEffect(() => { let on = true; Promise.all([getPage(id), getBlob(id, 'orig')]).then(async ([p, b]) => { if (!on) return; if (!p || !b) return setOrig(null); setE({ quad: p.quad, rotation: p.rotation, filter: p.filter, bright: p.bright ?? 0, contrast: p.contrast ?? 0 }); if (p.needsCheck) setMode('crop'); const s = await decode(b, 1100); if (on) { setSrc(s); setOrig(b) } }).catch(() => on && setOrig(null)); return () => { on = false } }, [id])
  const flat = useRef<{ k: string; big: Img; small: Img } | null>(null), k = JSON.stringify([e.quad, e.rotation])
  if (src && mode === 'look' && flat.current?.k !== k) { const big = rotate(warp(src, e.quad), e.rotation); flat.current = { k, big, small: warp(big, FULL, 150) } }
  const shown = useUrl(src && mode === 'look' ? () => encode(look(flat.current!.big, e), 0.85) : null, [src, k, e.filter, e.bright, e.contrast, mode])
  const photo = useUrl(orig ? () => scaleJpeg(orig, 1100, 0.85) : null, [orig])
  if (orig === null) return <Gone />
  const bad = !isConvex(e.quad)
  const save = async () => { if (busy) return; setBusy(true); try { await editPage(id, e, settings.value.autoOcr); buzz(); leave(`/d/${docId}/p/${id}`) } catch { oops(); setBusy(false) } }
  const auto = async () => { const q = await findQuad(orig!); q ? setE({ ...e, quad: q }) : toast(t('noEdge')) }
  return <><Bar title={t('edit')} back={() => leave(`/d/${docId}/p/${id}`)}><Btn kind="primary" disabled={busy || !src || bad} onClick={save}>{t('save')}</Btn></Bar>
    <main class="edit" data-wait={src || orig === null ? undefined : ''}><Tabs value={mode} disabled={bad} items={[['look', t('look')], ['crop', t('crop')]]} onPick={setMode} />
      <div class="stage">{mode === 'look' ? shown && <img data-hero={id} src={shown} alt={t(e.filter)} /> : photo && <Crop url={photo} quad={e.quad} bad={bad} onChange={quad => setE(x => ({ ...x, quad }))} />}</div>
      {mode === 'look' && <div class="sliders"><Slide label={t('bright')} value={e.bright ?? 0} onChange={bright => setE(x => ({ ...x, bright }))} /><Slide label={t('contrast')} value={e.contrast ?? 0} onChange={contrast => setE(x => ({ ...x, contrast }))} /></div>}
      {mode === 'look' ? <div class="strip">{src && FILTERS.map(f => <Chip key={f} base={flat.current!.small} f={f} on={f === e.filter} pick={() => setE({ ...e, filter: f })} />)}<Btn icon={RotateCw} onClick={() => setE({ ...e, rotation: (e.rotation + 90) % 360 })}>{t('rotate')}</Btn></div>
        : <div class="strip"><Btn icon={ScanSearch} disabled={!orig} onClick={() => void auto().catch(oops)}>{t('autoEdge')}</Btn><Btn icon={Maximize} onClick={() => setE({ ...e, quad: FULL })}>{t('reset')}</Btn>{bad && <p role="alert" class="err">{t('badQuad')}</p>}</div>}
    </main></>
}

function Crop({ url, quad, bad, onChange }: { url: string; quad: Quad; bad: boolean; onChange: (q: Quad) => void }) {
  const [ready, setReady] = useState(false), box = useRef<HTMLDivElement>(null), drag = useRef<number | null>(null)
  const set = (i: number, x: number, y: number) => onChange(quad.map((p, j) => j === i ? [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))] : p) as Quad)
  const move = (ev: PointerEvent) => { if (drag.current === null) return; const r = box.current!.getBoundingClientRect(); set(drag.current, (ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height) }
  const key = (i: number, ev: KeyboardEvent) => { const s = ev.shiftKey ? 0.05 : 0.01, d = ({ ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] } as Record<string, number[]>)[ev.key]; if (d) { ev.preventDefault(); set(i, quad[i][0] + d[0], quad[i][1] + d[1]) } }
  return <div class="crop" ref={box} onPointerMove={move} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}><img src={url} alt="" draggable={false} onLoad={() => setReady(true)} />
    <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true"><path class="shade" fill-rule="evenodd" d={`M0 0H1V1H0Z M${quad.map(p => p.join(' ')).join('L')}Z`} /><polygon class={bad ? 'bad' : ''} points={quad.map(p => p.join(',')).join(' ')} /></svg>
    {ready && quad.map((p, i) => <button type="button" class="handle" style={{ left: `${p[0] * 100}%`, top: `${p[1] * 100}%` }} aria-label={t('corner', { n: i + 1 })} onKeyDown={ev => key(i, ev)} onPointerDown={ev => { ev.preventDefault(); ev.currentTarget.focus(); box.current!.setPointerCapture(ev.pointerId); drag.current = i }} />)}</div>
}
