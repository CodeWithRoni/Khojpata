import { useState } from 'preact/hooks'
import { ChevronLeft, ChevronRight, Crop, PenLine, RefreshCw, RotateCw } from 'lucide-preact'
import { editPage, getDoc, getPage, replacePage } from '../lib/db.ts'
import { settings } from '../lib/settings.ts'
import { t } from '../lib/i18n.ts'
import { Bar, Btn, Confirm, Pic, go, leave, oops, useLive } from './kit.tsx'
import { useCapture } from './capture.tsx'
import { Gone, TextPane } from './doc.tsx'

export function PageView({ docId, id, tab }: { docId: string; id: string; tab: 'p' | 't' }) {
  const live = useLive(async () => { const d = await getDoc(docId), p = await getPage(id); return d && p && !d.deletedAt ? { d, p } : null }, [docId, id]), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false)
  const cap = useCapture(null, null, { limit: 1, onImages: ([b], cropped) => replacePage(id, b, !cropped, settings.value.autoOcr) })
  if (!live) return <><Bar title="" back={() => leave(`/d/${docId}`)} /><main /></>
  if (!live.v) return <Gone />
  const { d, p } = live.v, i = d.pageIds.indexOf(id), to = (j: number) => location.replace(`#/d/${docId}/${tab}/${d.pageIds[j]}`)
  const turn = async () => { if (busy) return; setBusy(true); try { await editPage(id, q => ({ rotation: (q.rotation + 90) % 360 }), settings.value.autoOcr) } catch { oops() } finally { setBusy(false) } }
  return <><Bar title={t('page', { n: i + 1 })} back={() => leave(`/d/${docId}`)}>{d.pageIds.length > 1 && <><Btn icon={ChevronLeft} label={t('prev')} disabled={i <= 0} onClick={() => to(i - 1)} /><Btn icon={ChevronRight} label={t('next')} disabled={i >= d.pageIds.length - 1} onClick={() => to(i + 1)} /></>}</Bar>
    <div class="tabs" role="group">{(['p', 't'] as const).map(k => <button type="button" aria-pressed={tab === k} onClick={() => location.replace(`#/d/${docId}/${k}/${id}`)}>{t(k === 'p' ? 'image' : 'text')}</button>)}</div>
    {tab === 't' ? <TextPane key={id} id={id} /> : <><main class="one"><Pic id={id} kind="view" rev={p.rev} alt={t('page', { n: i + 1 })} /></main>{cap.inputs}
      <nav class="dock"><Btn icon={Crop} disabled={cap.busy} onClick={() => go(`/d/${docId}/e/${id}`)}>{t('cropLook')}</Btn><Btn icon={PenLine} disabled={cap.busy} onClick={() => go(`/d/${docId}/m/${id}`)}>{t('write')}</Btn><Btn icon={RotateCw} disabled={busy || cap.busy} onClick={turn}>{t('rotate')}</Btn><Btn icon={RefreshCw} disabled={cap.busy} onClick={() => setAsk(true)}>{t('retakePage')}</Btn></nav></>}
    {ask && <Confirm danger={false} title={t('retakeQ')} body={t('retakeBody')} action={t('doRetake')} onClose={() => setAsk(false)} onYes={() => void cap.scan()} />}</>
}
