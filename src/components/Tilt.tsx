'use client'
import { useRef, type ReactNode } from 'react'
import { calm } from './ui'

/** Leans its content toward the pointer. Writes CSS variables only, so nothing re-renders. */
export function Tilt({ children, max = 9, className = '' }: { children: ReactNode; max?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div ref={ref} className={`tilt ${className}`}
      onPointerMove={(e) => {
        const el = ref.current
        if (!el || e.pointerType !== 'mouse' || calm()) return
        const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
        el.style.setProperty('--rx', `${((0.5 - y) * max).toFixed(2)}deg`); el.style.setProperty('--ry', `${((x - 0.5) * max).toFixed(2)}deg`)
        el.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`); el.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`)
        el.classList.add('hot')
      }}
      onPointerLeave={() => { const el = ref.current; if (el) { el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); el.classList.remove('hot') } }}>
      <div className="tilt-in">{children}<span className="glare" aria-hidden="true" /></div>
    </div>
  )
}
