export interface Settings { lang: 'bn' | 'en'; theme: 'system' | 'light' | 'dark'; autoOcr: boolean; ocrLang: 'ben+eng' | 'eng'; sort: 'updated' | 'created' | 'title'; backupAsk: number; lock: boolean; view: 'grid' | 'list' }
const def: Settings = { lang: 'bn', theme: 'system', autoOcr: true, ocrLang: 'ben+eng', sort: 'updated', backupAsk: 0, lock: false, view: 'grid' }
const load = () => { try { return { ...def, ...JSON.parse(localStorage.getItem('settings') || '{}') } as Settings } catch { return { ...def } } }
const subs = new Set<() => void>()
const apply = (s: Settings) => { s.theme === 'system' ? delete document.documentElement.dataset.theme : document.documentElement.dataset.theme = s.theme; document.documentElement.lang = s.lang }
export const settings = { value: load() }
apply(settings.value)
export const setSetting = (p: Partial<Settings>) => {
  settings.value = { ...settings.value, ...p }; try { localStorage.setItem('settings', JSON.stringify(settings.value)) } catch { /* private mode */ }
  apply(settings.value); subs.forEach(f => f())
}
export const onSettings = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
