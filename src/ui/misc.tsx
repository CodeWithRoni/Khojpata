import { useEffect, useRef, useState } from 'preact/hooks'
import { Camera, ChevronRight, Images } from 'lucide-preact'
import { addPages, DAY, listDocs, getPage, purge, restore } from '../lib/db.ts'
import { composeCard, findQuad, render } from '../lib/image.ts'
import { FULL } from '../lib/pixels.ts'
import { makeBackup, restoreBackup } from '../lib/export.ts'
import { canLock, isNative, nativeScan, share, unlock } from '../lib/native.ts'
import { setSetting, settings } from '../lib/settings.ts'
import { stamp, t } from '../lib/i18n.ts'
import { Bar, Btn, Choice, Confirm, Empty, Pic, Switch, go, leave, swapTo, oops, toast, useLive } from './kit.tsx'

export function CardView() {
  const [side, setSide] = useState<(Blob | null)[]>([null, null]), [urls, setUrls] = useState(['', '']), [busy, setBusy] = useState(false), at = useRef(0), cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null)
  useEffect(() => { const u = side.map(b => b ? URL.createObjectURL(b) : ''); setUrls(u); return () => u.forEach(x => x && URL.revokeObjectURL(x)) }, [side])
  const put = (b: Blob[]) => setSide(s => { const n = [...s]; if (b.length > 1) return [b[0], b[1]]; n[at.current] = b[0]; return n })
  const picked = async (e: Event) => { const i = e.currentTarget as HTMLInputElement, f = i.files?.[0]; i.value = ''; if (!f) return; setBusy(true)
    try { const q = await findQuad(f); put([(await render(f, { quad: q ?? FULL, rotation: 0, filter: 'original' }, 1600)).blob]) } catch { toast(t('badImages', { n: 1 })) } finally { setBusy(false) } }
  const take = async (i: number) => { at.current = i; const r = await nativeScan(side[0] || side[1] ? 1 : 2); r ? r.length && put(r) : cam.current?.click() }
  const make = async () => { if (busy) return; setBusy(true); try { const r = await addPages({ title: t('cardTitle', { d: stamp() }), folderId: null }, [await composeCard(side[0]!, side[1]!)], { crop: false, ocr: settings.value.autoOcr }); if (!r.docId) throw 0; swapTo(`/d/${r.docId}`, 'push') } catch { oops(); setBusy(false) } }
  const both = side[0] && side[1]
  return <><Bar title={t('idcard')} back={() => leave()} /><main class="card pad"><p>{t('cardHint')}</p>
    {[0, 1].map(i => <section><h2>{t(i ? 'backSide' : 'front')}</h2><div class="slot">{urls[i] ? <img src={urls[i]} alt={t(i ? 'backSide' : 'front')} /> : <span>{t(i ? 'backSide' : 'front')}</span>}</div>
      <div class="row"><Btn icon={Camera} disabled={busy} onClick={() => void take(i)}>{t(side[i] ? 'retake' : 'take')}</Btn><Btn icon={Images} disabled={busy} onClick={() => { at.current = i; gal.current?.click() }}>{t('gallery')}</Btn></div></section>)}
    <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={picked} /><input ref={gal} data-testid="card-file" type="file" accept="image/*" hidden onChange={picked} /></main>
    <nav class="dock">{!both && <span class="muted">{t('needBoth')}</span>}<Btn kind="primary" class="fab" disabled={!both || busy} onClick={make}>{t('makePage')}</Btn></nav></>
}

export function SettingsView() {
  const s = settings.value, [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null)
  const run = async (f: () => Promise<unknown>, err: () => void) => { if (busy) return; setBusy(true); try { await f() } catch { err() } finally { setBusy(false) } }
  return <><Bar title={t('settings')} back={() => leave()} /><main class="pad set">
    <Choice label={t('language')} value={s.lang} options={[['bn', 'বাংলা'], ['en', 'English']]} onPick={lang => setSetting({ lang })} />
    <Choice label={t('theme')} value={s.theme} options={[['system', t('system')], ['light', t('light')], ['dark', t('dark')]]} onPick={theme => setSetting({ theme })} />
    <Choice label={t('ocrLang')} value={s.ocrLang} options={[['ben+eng', t('both')], ['eng', t('engOnly')]]} onPick={ocrLang => setSetting({ ocrLang })} />
    <Switch label={t('autoOcr')} hint={t('autoOcrHint')} on={s.autoOcr} onChange={autoOcr => setSetting({ autoOcr })} />
    {isNative && <Switch label={t('lock')} hint={t('lockHint')} on={s.lock} onChange={v => void (async () => { if (v && !(await canLock())) return toast(t('lockNo')); if (await unlock(t('unlock'))) setSetting({ lock: v }) })()} />}
    <section><p class="muted">{t('backupHint')}</p><div class="row wrap"><Btn disabled={busy} onClick={() => run(async () => { await share([await makeBackup()]); setSetting({ backupAsk: Date.now() }) }, oops)}>{t('backup')}</Btn><Btn disabled={busy} onClick={() => file.current?.click()}>{t('restoreB')}</Btn></div>
      <input ref={file} data-testid="restore" type="file" accept=".zip,application/zip" hidden onChange={e => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) void run(async () => toast(t('restored', { n: await restoreBackup(f) })), () => toast(t('badBackup'))) }} /></section>
    <button type="button" class="link" onClick={() => go('/trash')}><span>{t('trash')}</span><ChevronRight size={20} aria-hidden="true" /></button>
    <button type="button" class="link" onClick={() => go('/privacy')}><span>{t('privacy')}</span><ChevronRight size={20} aria-hidden="true" /></button>
    <p class="muted">{t('offline')}</p></main></>
}

export const PrivacyView = () => <><Bar title={t('privacy')} back={() => leave('/settings')} /><main class="pad set">{(['p1', 'p2', 'p3', 'p4'] as const).map(k => <p key={k}>{t(k)}</p>)}</main></>

export function TrashView() {
  const live = useLive(async () => Promise.all((await listDocs()).filter(d => d.deletedAt).sort((a, b) => b.deletedAt! - a.deletedAt!).map(async d => ({ d, p: await getPage(d.pageIds[0]) }))), [])?.v, [ask, setAsk] = useState<{ id: string; title: string } | null>(null)
  return <><Bar title={t('trash')} back={() => leave('/settings')} /><main><p class="muted pad">{t('trashHint')}</p>
    {live && (live.length ? <ul class="docs">{live.map(({ d, p }) => <li key={d.id}><div class="doc"><span class="thumb"><span class="leaf">{p && <Pic id={p.id} kind="thumb" rev={p.rev} alt="" />}</span></span><span class="meta"><b>{d.title}</b><small>{t('daysLeft', { n: Math.max(0, Math.ceil(30 - (Date.now() - d.deletedAt!) / DAY)) })}</small><span class="row wrap"><Btn onClick={() => void restore([d.id]).catch(oops)}>{t('restore')}</Btn><Btn onClick={() => setAsk(d)}>{t('forever')}</Btn></span></span></div></li>)}</ul> : <Empty title={t('trashEmpty')} art />)}</main>
    {ask && <Confirm title={t('forever')} body={t('foreverBody', { t: ask.title })} action={t('forever')} onClose={() => setAsk(null)} onYes={() => void purge([ask.id]).catch(oops)} />}</>
}

/** ফোনের screen lock পরে তুলে দিলে আটকে না গিয়ে খুলে যায়। */
export function LockView({ onOpen }: { onOpen: () => void }) {
  const go = async () => { if (!(await canLock()) || await unlock(t('unlock'))) onOpen() }
  useEffect(() => { void go() }, [])
  return <main class="locked"><Empty title={t('locked')}><Btn kind="primary" onClick={go}>{t('unlock')}</Btn></Empty></main>
}
