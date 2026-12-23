'use client'
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { airline } from '../data/airlines'
import type { Status } from '../lib/store'

export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [size, set] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () => set((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, size] as const
}
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function Popover({ label, value, sub, children, className = '', wide }: { label: string; value: ReactNode; sub?: ReactNode; className?: string; wide?: boolean; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null)
  const id = useId()
  const close = () => { setOpen(false); btn.current?.focus() }
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    const focus = (e: FocusEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', down); document.addEventListener('keydown', key); document.addEventListener('focusin', focus)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key); document.removeEventListener('focusin', focus) }
  }, [open])
  useLayoutEffect(() => {
    // Keep the panel inside the screen whatever field opened it.
    const el = pop.current
    if (!open || !el) return
    const r = el.getBoundingClientRect(), over = r.right - (document.documentElement.clientWidth - 12)
    if (over > 0) el.style.transform = `translateX(${-Math.min(over, r.left - 12)}px)`
  }, [open])
  return (
    <div className={`field ${className}`} ref={box}>
      <button type="button" ref={btn} className="field-btn" aria-expanded={open} aria-controls={open ? id : undefined} aria-haspopup="dialog" onClick={() => setOpen(!open)}>
        <span className="field-label">{label}</span>
        <span className="field-value">{value}</span>
        {sub && <span className="field-sub">{sub}</span>}
      </button>
      {open && <div id={id} ref={pop} role="dialog" aria-label={label} className={`pop ${wide ? 'pop-wide' : ''}`}>{children(close)}</div>}
    </div>
  )
}

/** A drawn tail fin per airline, used in place of a logo. */
export function Fin({ code, size = 34 }: { code: string; size?: number }) {
  const a = airline(code), id = useId()
  const inner = {
    sun: <circle cx="25" cy="15" r="8" fill={a.color2} />,
    wave: <path d="M0 30q10-9 20 0t20 0v5q-10 9-20 0T0 35zM0 18q10-9 20 0t20 0v4q-10 9-20 0T0 22z" fill={a.color2} />,
    bars: <path d="M0 14h40v4H0zM0 22h40v4H0zM0 30h40v4H0z" fill={a.color2} />,
    crescent: <path d="M29 9a11 11 0 1 0 6 18A9 9 0 1 1 29 9z" fill={a.color2} />,
    peak: <path d="M4 40 24 12l16 20v8z" fill={a.color2} />,
    split: <path d="M40 0v40H20z" fill={a.color2} opacity=".92" />,
  }[a.mark]
  return (
    <svg className="fin" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <clipPath id={id}><path d="M3 38 20 5q1.500-3 5-3h11q2 0 1.700 2L33 38z" /></clipPath>
      <g clipPath={`url(#${id})`}><rect width="40" height="40" fill={a.color} />{inner}</g>
    </svg>
  )
}

const STATUS: Record<Status, string> = { held: 'On hold', queued: 'Paid, to issue', ticketed: 'Ticketed', cancelled: 'Cancelled', refunded: 'Refunded' }
export const StatusTag = ({ status, expired }: { status: Status; expired?: boolean }) => <span className={`tag tag-${expired ? 'cancelled' : status}`}>{expired ? 'Hold expired' : STATUS[status]}</span>

export function Stepper({ label, note, value, min, max, onChange }: { label: string; note?: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="stepper">
      <span><b>{label}</b>{note && <small>{note}</small>}</span>
      <button type="button" aria-label={`Fewer: ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <output aria-live="polite">{value}</output>
      <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </div>
  )
}

/** Fades content in once it scrolls into view. Content is visible without script support. */
export function useReveal() {
  useEffect(() => {
    if (calm() || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { rootMargin: '0px 0px -8% 0px' })
    document.querySelectorAll('[data-rise]').forEach((el) => {
      if (el.getBoundingClientRect().top < innerHeight) return
      el.classList.add('rise'); io.observe(el)
    })
    return () => io.disconnect()
  }, [])
}
