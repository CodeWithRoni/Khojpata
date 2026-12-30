// স্ক্রিন বদল, ক্রম বদল আর ছোঁয়ার সাড়া। ফোনে "animation কমান" চালু থাকলে সব বন্ধ।
import { useLayoutEffect, useRef } from 'preact/hooks'
import type { RefObject } from 'preact'
export const EASE = 'cubic-bezier(.2,.85,.25,1)'
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

type Nav = 'push' | 'back' | 'fade' | 'next' | 'prev'
const here = () => location.hash.slice(1) || '/'
const stack = [here()], scrolls = new Map<string, number>()
let hint: { nav: Nav; replace: boolean } | null = null, hero = ''
export const go = (p: string) => { if (p === here()) return; hint = { nav: 'push', replace: false }; location.hash = p }
export const swapTo = (p: string, nav: Nav = 'fade') => { if (p === here()) return; hint = { nav, replace: true }; location.replace(`#${p}`) }
export const leave = (p = '/') => { history.length > 1 ? history.back() : swapTo(p, 'back') }

const seen = (id: string) => { for (const e of document.querySelectorAll<HTMLElement>(`[data-hero="${CSS.escape(id)}"]`)) { const r = e.getBoundingClientRect(); if (r.width && r.bottom > 40 && r.top < innerHeight - 40) return e } return null }
/** নতুন স্ক্রিনের ডেটা আসা পর্যন্ত একটু অপেক্ষা, যেন ফাঁকা স্ক্রিন না দেখায়। বেশিক্ষণ নয়। */
const ready = async () => { for (let i = 0; i < 24; i++) { await new Promise(r => setTimeout(r, 8)); if (!document.querySelector('[data-wait]')) return } }

/** চাপা কাগজটা (data-hero) এক স্ক্রিন থেকে আরেক স্ক্রিনে উড়ে যায়। */
export function route(apply: (p: string) => void) {
  history.scrollRestoration = 'manual'
  const press = (e: Event) => { const h = (e.target as Element).closest?.<HTMLElement>('[data-hero]') ?? (e.target as Element).closest?.('.doc, li')?.querySelector<HTMLElement>('[data-hero]'); if (h) hero = h.dataset.hero! }
  const move = () => {
    const p = here(), { nav, replace } = hint ?? { nav: 'back' as Nav, replace: false }, was = stack.at(-1)!; hint = null
    scrolls.set(was, scrollY)
    if (replace) stack[stack.length - 1] = p
    else if (nav === 'back') { const i = stack.lastIndexOf(p, stack.length - 2); i >= 0 ? stack.length = i + 1 : stack.push(p) } else stack.push(p)
    const land = async () => { apply(p); await ready(); scrollTo(0, nav === 'back' ? scrolls.get(p) ?? 0 : 0) }
    if (calm() || !document.startViewTransition || document.querySelector('dialog[open]')) return void land()
    if (nav === 'back' && /^\/($|f\/)/.test(p)) hero = document.querySelector<HTMLElement>('.pages [data-hero]')?.dataset.hero ?? hero
    const root = document.documentElement, a = nav === 'push' || nav === 'back' ? seen(hero) : null; let b: HTMLElement | null = null
    root.dataset.nav = nav; if (a) a.style.viewTransitionName = 'paper'
    const v = document.startViewTransition(async () => { if (a) a.style.viewTransitionName = ''; await land(); b = a && seen(hero); if (b) b.style.viewTransitionName = 'paper' })
    v.finished.catch(() => {}).then(() => { if (b) b.style.viewTransitionName = '' }); v.ready.catch(() => {})
  }
  addEventListener('hashchange', move); addEventListener('click', press, true)
  return () => { removeEventListener('hashchange', move); removeEventListener('click', press, true) }
}

/** তালিকায় কিছু যোগ, বাদ বা সরলে [data-k] গুলো নতুন জায়গায় ভেসে যায়। */
export function useFlip(ref: RefObject<HTMLElement | null>, key: string, skip?: string | null) {
  const last = useRef<Map<string, [number, number]> | null>(null)
  useLayoutEffect(() => {
    if (!ref.current) return
    const now = new Map<string, [number, number]>(), was = last.current
    for (const e of ref.current.querySelectorAll<HTMLElement>('[data-k]')) {
      const k = e.dataset.k!, p: [number, number] = [e.offsetLeft, e.offsetTop], o = was?.get(k); now.set(k, p)
      if (!was || k === skip || calm()) continue
      if (!o) e.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE })
      else if (o[0] !== p[0] || o[1] !== p[1]) e.animate([{ transform: `translate(${o[0] - p[0]}px,${o[1] - p[1]}px)` }, { transform: 'none' }], { duration: 300, easing: EASE })
    }
    last.current = now
  }, [key])
}

/** বন্ধ হওয়া sheet এর একটা ছবি নেমে যায়; আসলটা তখনই চলে গেছে, তাই কাজ আটকায় না। */
export function sinkSheet(d: HTMLDialogElement) {
  if (calm() || !d.isConnected) return
  const r = d.getBoundingClientRect(), g = document.createElement('div'), veil = document.createElement('div')
  g.className = 'ghost'; g.inert = true; g.ariaHidden = 'true'; g.append(...[...d.childNodes].map(n => n.cloneNode(true)))
  Object.assign(g.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, borderRadius: getComputedStyle(d).borderRadius })
  veil.className = 'veil'; document.body.append(veil, g); g.scrollTop = d.scrollTop
  veil.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' })
  g.animate([{ transform: 'none' }, { transform: `translateY(${innerHeight - r.top}px)` }], { duration: 240, easing: 'cubic-bezier(.4,0,1,.8)', fill: 'forwards' }).finished.catch(() => {}).then(() => { g.remove(); veil.remove() })
}
