import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import '@fontsource/noto-sans-bengali/400.css'
import '@fontsource/noto-sans-bengali/600.css'
import '@fontsource/noto-sans-bengali/700.css'
import './tokens.css'
import './app.css'
import { purgeOld } from './lib/db.ts'
import { startOcr } from './lib/ocr.ts'
import { initNative, isNative, onActive } from './lib/native.ts'
import { onSettings, settings } from './lib/settings.ts'
import { Home } from './ui/home.tsx'
import { DocView } from './ui/doc.tsx'
import { PageView } from './ui/page.tsx'
import { ArrangeView } from './ui/arrange.tsx'
import { MarkView } from './ui/mark.tsx'
import { BookView, CodeView, PhotoView } from './ui/tools.tsx'
import { EditView } from './ui/edit.tsx'
import { CardView, LockView, PrivacyView, SettingsView, TrashView } from './ui/misc.tsx'
import { ingest } from './ui/capture.tsx'
import { Toasts } from './ui/kit.tsx'

function App() {
  const [path, set] = useState(location.hash.slice(1) || '/'), [, tick] = useState(0), [locked, setLocked] = useState(isNative && settings.value.lock)
  useEffect(() => { let away = 0; onActive(on => { if (!on) away = Date.now(); else if (away && settings.value.lock && Date.now() - away > 60000) setLocked(true) }) }, [])
  useEffect(() => { const f = () => { set(location.hash.slice(1) || '/'); scrollTo(0, 0) }; addEventListener('hashchange', f); const off = onSettings(() => tick(n => n + 1)); return () => { removeEventListener('hashchange', f); off() } }, [])
  const [, a, id, b, sub] = path.split('/')
  const view = a === 'd' && b === 'e' ? <EditView key={sub} docId={id} id={sub} /> : a === 'd' && b === 'm' ? <MarkView key={sub} docId={id} id={sub} /> : a === 'd' && b === 'a' ? <ArrangeView key={id} id={id} /> : a === 'd' && (b === 'p' || b === 't') ? <PageView key={sub} docId={id} id={sub} tab={b} /> : a === 'd' ? <DocView key={id} id={id} />
    : a === 'card' ? <CardView /> : a === 'book' ? <BookView /> : a === 'code' ? <CodeView /> : a === 'photo' ? <PhotoView /> : a === 'settings' ? <SettingsView /> : a === 'privacy' ? <PrivacyView /> : a === 'trash' ? <TrashView /> : <Home key={id ?? ''} folderId={a === 'f' ? id : null} />
  return <>{locked ? <LockView onOpen={() => setLocked(false)} /> : null}<div class="app" hidden={locked} inert={locked}>{view}</div><Toasts /></>
}
render(<App />, document.getElementById('app')!)
navigator.storage?.persist?.().catch(() => {})
initNative(b => void ingest(b, true, null, null, () => {}))
purgeOld().catch(() => {}); startOcr().catch(() => {})
