import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { App } from '@capacitor/app'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { DocumentScanner } from '@capacitor-mlkit/document-scanner'
import { BiometricAuth } from '@aparajita/capacitor-biometric-auth'
import { BarcodeScanner } from '@capacitor-mlkit/barcode-scanning'
import { Printer } from '@capgo/capacitor-printer'
import { Zip, ZipPassThrough } from 'fflate'

export const isNative = Capacitor.isNativePlatform()
const load = (uris: string[] = []) => Promise.all(uris.map(async u => (await fetch(Capacitor.convertFileSrc(u))).blob()))

/** null = scanner নেই বা চলে না, তখন camera/gallery picker ব্যবহার হবে। [] = user বাতিল করেছে। */
export async function nativeScan(pageLimit: number): Promise<Blob[] | null> {
  if (!isNative) return null
  try {
    if (!(await DocumentScanner.isGoogleDocumentScannerModuleAvailable()).available) { DocumentScanner.installGoogleDocumentScannerModule().catch(() => {}); return null }
    return await load((await DocumentScanner.scanDocument({ pageLimit, galleryImportAllowed: true, resultFormats: 'JPEG', scannerMode: 'FULL' })).scannedImages)
  } catch (e) { return /cancel/i.test(String((e as Error)?.message)) ? [] : null }
}

/** scanner খোলা থাকতে Android app বন্ধ করে দিলে ফল এই পথে আসে। */
export function initNative(onScan: (b: Blob[]) => void) {
  if (!isNative) return
  App.addListener('backButton', ({ canGoBack }) => {
    const top = document.querySelector<HTMLDialogElement>('dialog[open]')
    if (top) top.dispatchEvent(new Event('cancel', { cancelable: true })); else if (canGoBack) history.back(); else App.exitApp()
  })
  App.addListener('appRestoredResult', async r => { if (r.pluginId === 'DocumentScanner' && r.success && r.data?.scannedImages?.length) onScan(await load(r.data.scannedImages)) })
  Filesystem.rmdir({ path: 'share', directory: Directory.Cache, recursive: true }).catch(() => {})
}

const b64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(',')[1] ?? ''); r.onerror = () => no(r.error); r.readAsDataURL(b) })
const CHUNK = 3 * 1024 * 1024 // ৩ এর গুণিতক, নইলে base64 জোড়া লাগে না

async function toCache(files: File[]) {
  const uris: string[] = []
  for (const f of files) {
    const path = `share/${f.name}`
    for (let i = 0; i === 0 || i < f.size; i += CHUNK) { const o = { path, directory: Directory.Cache, data: await b64(f.slice(i, i + CHUNK)) }; i ? await Filesystem.appendFile(o) : await Filesystem.writeFile({ ...o, recursive: true }) }
    uris.push((await Filesystem.getUri({ path, directory: Directory.Cache })).uri)
  }
  return uris
}
async function shareNative(files: File[]) {
  try { await Share.share({ files: await toCache(files) }) } catch (e) { if (!/cancel/i.test(String((e as Error)?.message))) throw e }
}
async function zipOf(files: File[]) {
  const parts: Uint8Array[] = [], z = new Zip((_, c) => parts.push(c))
  for (const f of files) { const e = new ZipPassThrough(f.name); z.add(e); e.push(new Uint8Array(await f.arrayBuffer()), true) }
  z.end(); return new File(parts as BlobPart[], files[0].name.replace(/-1\.jpg$/, '') + '.zip', { type: 'application/zip' })
}
export async function download(files: File[]) {
  const f = files.length > 1 ? await zipOf(files) : files[0], a = document.createElement('a'), u = URL.createObjectURL(f)
  a.href = u; a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000)
}
export async function share(files: File[]) {
  if (isNative) return shareNative(files)
  if (navigator.canShare?.({ files })) { try { return await navigator.share({ files }) } catch (e) { if ((e as Error).name === 'AbortError') return } }
  await download(files)
}

export async function print(pdf: File) {
  if (isNative) { const [path] = await toCache([pdf]); return Printer.printPdf({ path, name: pdf.name }) }
  const u = URL.createObjectURL(pdf), f = document.createElement('iframe'); f.hidden = true; f.src = u; document.body.append(f)
  await new Promise(r => { f.onload = r }); f.contentWindow!.print(); setTimeout(() => { f.remove(); URL.revokeObjectURL(u) }, 60000)
}

/** null = ফোনের scanner নেই, ছবি তুলে পড়তে হবে। '' = বাতিল। */
export async function nativeCode(): Promise<string | null> {
  if (!isNative) return null
  try {
    if (!(await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable()).available) { BarcodeScanner.installGoogleBarcodeScannerModule().catch(() => {}); return null }
    return (await BarcodeScanner.scan()).barcodes[0]?.rawValue ?? ''
  } catch (e) { return /cancel/i.test(String((e as Error)?.message)) ? '' : null }
}

/** ফোনের নিজের lock (আঙুলের ছাপ, মুখ বা PIN)। আলাদা PIN নেই, তাই ভুলে যাওয়ার ভয়ও নেই। */
export const canLock = async () => isNative && (await BiometricAuth.checkBiometry().catch(() => null))?.deviceIsSecure === true
export const unlock = (reason: string) => BiometricAuth.authenticate({ reason, androidTitle: 'খোঁজপাতা', allowDeviceCredential: true }).then(() => true, () => false)
/** app আড়ালে গেলে false, ফিরলে true। */
export const onActive = (f: (active: boolean) => void) => { if (isNative) void App.addListener('appStateChange', s => f(s.isActive)) }

/** ছোট্ট কাঁপুনি: বাছাই, তোলা, সেভ। */
export const buzz = () => { if (isNative) Haptics.impact({ style: ImpactStyle.Light }).catch(() => {}) }
/** ওপরের ঘড়ি-ব্যাটারির রং app এর থিমের সাথে মেলে। */
export const tintBars = (theme: 'system' | 'light' | 'dark') => { if (isNative) SystemBars.setStyle({ style: theme === 'system' ? SystemBarsStyle.Default : theme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {}) }
