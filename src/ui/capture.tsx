import { useRef, useState } from 'preact/hooks'
import { addPages } from '../lib/db.ts'
import { nativeScan } from '../lib/native.ts'
import { settings } from '../lib/settings.ts'
import { stamp, t } from '../lib/i18n.ts'
import { go, oops, toast } from './kit.tsx'

export async function ingest(images: Blob[], cropped: boolean, target: string | null, folderId: string | null, progress: (s: string) => void) {
  if (!images.length) return
  try {
    const r = await addPages(target ?? { title: t('docTitle', { d: stamp() }), folderId, autoTitle: true }, images, { crop: !cropped, ocr: settings.value.autoOcr, filter: cropped ? 'original' : 'magic' }, n => progress(t('adding', { n, m: images.length })))
    if (r.failed) toast(t('badImages', { n: r.failed }))
    if (r.docId && !target) go(`/d/${r.docId}`)
  } catch { oops() } finally { progress('') }
}
/** native scanner, না থাকলে camera/gallery picker। */
export function useCapture(target: string | null, folderId: string | null) {
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null), [busy, setBusy] = useState('')
  const picked = (e: Event) => { const i = e.currentTarget as HTMLInputElement, f = [...i.files ?? []]; i.value = ''; void ingest(f, false, target, folderId, setBusy) }
  const scan = async () => { if (busy) return; const r = await nativeScan(50); r ? void ingest(r, true, target, folderId, setBusy) : cam.current?.click() }
  const inputs = <><input ref={cam} data-testid="camera" type="file" accept="image/*" capture="environment" hidden onChange={picked} /><input ref={gal} data-testid="gallery" type="file" accept="image/*" multiple hidden onChange={picked} />{busy && <div class="busy" role="status"><i /><span>{busy}</span></div>}</>
  return { scan, pick: () => { if (!busy) gal.current?.click() }, inputs, busy: !!busy }
}
