import { useRef, useState } from 'preact/hooks'
import { addPages, type AddOpts } from '../lib/db.ts'
import { buzz, nativeScan } from '../lib/native.ts'
import { settings } from '../lib/settings.ts'
import { stamp, t } from '../lib/i18n.ts'
import { go, oops, toast } from './kit.tsx'

export async function ingest(images: Blob[], cropped: boolean, target: string | null, folderId: string | null, progress: (s: string) => void, quads?: AddOpts['quads']) {
  if (!images.length) return
  try {
    const r = await addPages(target ?? { title: t('docTitle', { d: stamp() }), folderId, autoTitle: true }, images, { crop: !cropped, ocr: settings.value.autoOcr, filter: cropped ? 'original' : 'magic', quads }, n => progress(t('adding', { n, m: images.length })))
    if (r.failed) toast(t('badImages', { n: r.failed }))
    if (r.docId) buzz()
    if (r.docId && !target) go(`/d/${r.docId}`)
  } catch { oops() } finally { progress('') }
}
/** native scanner, না থাকলে camera/gallery picker। */
export interface CapOpts { quads?: AddOpts['quads']; limit?: number; plain?: boolean; onImages?: (b: Blob[], cropped: boolean) => Promise<unknown> }
export function useCapture(target: string | null, folderId: string | null, o: CapOpts = {}) {
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null), [busy, setBusy] = useState('')
  const picked = (e: Event) => { const i = e.currentTarget as HTMLInputElement, f = [...i.files ?? []]; i.value = ''; void take(f, false) }
  const take = async (f: Blob[], cropped: boolean) => { if (!o.onImages) return ingest(f, cropped, target, folderId, setBusy, o.quads); if (!f.length) return; setBusy(t('working', { n: 1, m: 1 })); try { await o.onImages(f, cropped) } catch { oops() } finally { setBusy('') } }
  const scan = async () => { if (busy) return; const r = o.plain ? null : await nativeScan(o.limit ?? 50); r ? void take(r, true) : cam.current?.click() }
  const inputs = <><input ref={cam} data-testid="camera" type="file" accept="image/*" capture="environment" hidden onChange={picked} /><input ref={gal} data-testid="gallery" type="file" accept="image/*" multiple={o.limit !== 1} hidden onChange={picked} />{busy && <div class="busy" role="status"><i /><span>{busy}</span></div>}</>
  return { scan, pick: () => { if (!busy) gal.current?.click() }, inputs, busy: !!busy }
}
