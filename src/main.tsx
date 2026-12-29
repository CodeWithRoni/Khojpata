import { render } from 'preact'
import { useEffect, useState } from 'preact/hooks'
import '@fontsource/noto-sans-bengali/400.css'
import '@fontsource/noto-sans-bengali/600.css'
import '@fontsource/noto-sans-bengali/700.css'
import './tokens.css'
import './app.css'
import { purgeOld } from './lib/db.ts'
import { startOcr } from './lib/ocr.ts'
import { initNative } from './lib/native.ts'
import { onSettings } from './lib/settings.ts'
import { Home } from './ui/home.tsx'
import { DocView, TextView } from './ui/doc.tsx'
import { EditView } from './ui/edit.tsx'
import { CardView, PrivacyView, SettingsView, TrashView } from './ui/misc.tsx'
import { ingest } from './ui/capture.tsx'
import { Toasts } from './ui/kit.tsx'

function App() {
  const [path, set] = useState(location.hash.slice(1) || '/'), [, tick] = useState(0)
  useEffect(() => { const f = () => { set(location.hash.slice(1) || '/'); scrollTo(0, 0) }; addEventListener('hashchange', f); const off = onSettings(() => tick(n => n + 1)); return () => { removeEventListener('hashchange', f); off() } }, [])
  const [, a, id, b, sub] = path.split('/')
  const view = a === 'd' && b === 'p' ? <EditView key={sub} docId={id} id={sub} /> : a === 'd' && b === 't' ? <TextView key={sub} docId={id} id={sub} /> : a === 'd' ? <DocView key={id} id={id} />
    : a === 'card' ? <CardView /> : a === 'settings' ? <SettingsView /> : a === 'privacy' ? <PrivacyView /> : a === 'trash' ? <TrashView /> : <Home key={id ?? ''} folderId={a === 'f' ? id : null} />
  return <>{view}<Toasts /></>
}
render(<App />, document.getElementById('app')!)
navigator.storage?.persist?.().catch(() => {})
initNative(b => void ingest(b, true, null, null, () => {}))
purgeOld().catch(() => {}); startOcr().catch(() => {})
