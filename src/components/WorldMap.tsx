'use client'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import world from '../data/world.json'
import { airport, AIRPORTS } from '../data/airports'
import { arc, project } from '../lib/geo'
import { calm, useSize } from './ui'

type View = { cx: number; cy: number; u: number; ax: number; ay: number }
export type MapRoute = { stops: string[]; on?: boolean }
type Pad = { t: number; r: number; b: number; l: number }

const Land = memo(() => <><path className="map-land" d={world.land} /><path className="map-home" d={world.bangladesh} /></>)
const ringUnits = (hours: number) => ((hours * 60 - 28) / 60) * 85

/** Frames a set of airports inside the box, leaving `pad` pixels free on each side. */
function fit(codes: string[], w: number, h: number, pad: Pad): View {
  const pts = codes.flatMap((c, i) => (i ? arc(codes[i - 1]!, c, 12) : [project(airport(c))]))
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const iw = Math.max(40, w - pad.l - pad.r), ih = Math.max(40, h - pad.t - pad.b)
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, u: Math.max((x1 - x0) / iw, (y1 - y0) / ih, 0.09), ax: (pad.l + iw / 2) / w, ay: (pad.t + ih / 2) / h }
}

function useTween(target: View | null) {
  const [view, set] = useState(target)
  const cur = useRef(target)
  const key = target ? Object.values(target).map((n) => n.toFixed(3)).join() : ''
  useEffect(() => {
    if (!target) return
    const from = cur.current
    if (!from || calm()) { cur.current = target; set(target); return }
    const t0 = performance.now()
    let id = 0
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 4)
      const mix = (a: number, b: number) => a + (b - a) * e
      const v = { cx: mix(from.cx, target.cx), cy: mix(from.cy, target.cy), ax: mix(from.ax, target.ax), ay: mix(from.ay, target.ay), u: Math.exp(mix(Math.log(from.u), Math.log(target.u))) }
      cur.current = v; set(v)
      if (k < 1) id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return view
}

const HERO_LABELS = ['DAC', 'DXB', 'JED', 'KUL', 'LHR', 'SIN', 'BKK', 'IST', 'KTM', 'DEL', 'DOH', 'NRT', 'SYD', 'CAN', 'MLE', 'FCO', 'RUH', 'MCT', 'KWI', 'CCU', 'MED', 'JFK', 'YYZ']

export function WorldMap({ routes, pad, hero, onPick, dark, still, label }: { routes: MapRoute[]; pad: Pad; hero?: { ax: number; ay: number; span: number; avoid?: { x: number; y: number } }; onPick?: (code: string) => void; dark?: boolean; still?: boolean; label: string }) {
  const [ref, { w, h }] = useSize<HTMLDivElement>()
  const [hover, setHover] = useState<string | null>(null)
  const active = routes.filter((r) => r.on)
  const target = useMemo<View | null>(() => {
    if (!w || !h) return null
    if (!hero) return fit([...new Set(routes.flatMap((r) => r.stops))].length > 1 ? routes.flatMap((r) => r.stops) : ['DAC', 'DXB'], w, h, pad)
    const { ax, ay, span } = hero
    let u = span / w
    const dest = active[0]?.stops.at(-1)
    if (dest) {
      const pts = active[0]!.stops.map((c) => project(airport(c)))
      const far = Math.max(...pts.map((p) => Math.hypot(...p)))
      const need = Math.max(...pts.map(([x, y]) => Math.max(x < 0 ? -x / (ax * w - pad.l) : x / ((1 - ax) * w - pad.r), y < 0 ? -y / (ay * h - pad.t) : y / ((1 - ay) * h - pad.b))))
      u = far < 90 ? Math.max(need, 0.12) : Math.max(u, need)
    }
    return { cx: 0, cy: 0, u, ax, ay }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, h, JSON.stringify(routes), hero?.ax, hero?.ay, hero?.span, JSON.stringify(pad)])
  const v = useTween(target)

  const px = ([x, y]: [number, number]): [number, number] => v ? [v.ax * w + (x - v.cx) / v.u, v.ay * h + (y - v.cy) / v.u] : [0, 0]
  const line = (stops: string[]) => stops.slice(1).map((c, i) => arc(stops[i]!, c).map((p) => px(p).map((n) => n.toFixed(1)).join(' ')).join(' L')).map((s) => `M${s}`).join(' ')
  const used = new Set(routes.flatMap((r) => r.stops)), lit = new Set(active.flatMap((r) => r.stops))

  // Labels: the active route first, then the rest, skipping any that would touch another.
  const codes = hero ? AIRPORTS.filter((a) => a.country !== 'Bangladesh' || a.code === 'DAC' || lit.has(a.code) || (v && v.u < 0.35)).map((a) => a.code) : [...used]
  const order = [...new Set([...lit, ...(hover ? [hover] : []), ...HERO_LABELS.filter((c) => codes.includes(c)), ...codes])]
  const boxes: [number, number, number, number][] = []
  const dots = v ? order.map((code) => [code, ...px(project(airport(code)))] as const) : []
  const marks = v ? order.map((code) => {
    const a = airport(code), [x, y] = px(project(a))
    const strong = lit.has(code) || code === 'DAC'
    const wide = a.city.length * (strong ? 9.2 : 7.6) + 14
    const inside = x > 6 && x < w - 6 && y > 10 && y < h - 6
    const blocked = !!hero?.avoid && x < hero.avoid.x && y < hero.avoid.y
    let side: 1 | -1 | 0 = 0
    for (const s of [1, -1] as const) {
      const b: [number, number, number, number] = s === 1 ? [x - 5, y - 11, x + wide, y + 11] : [x - wide, y - 11, x + 5, y + 11]
      if (side || b[0] < 4 || b[2] > w - 4 || (blocked && !strong)) continue
      if (boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue
      if (dots.some(([c, dx, dy]) => c !== code && dx > b[0] - 4 && dx < b[2] && dy > b[1] && dy < b[3])) continue
      side = s; boxes.push(b)
    }
    if (!side && strong) side = x > w * 0.7 ? -1 : 1 // the chosen route is always named
    return { a, x, y, side, strong, inside, blocked }
  }).filter((m) => m.inside && !(m.blocked && !m.strong)) : []

  return (
    <div className={`map ${dark ? 'map-dark' : ''}`} ref={ref} role={onPick ? 'group' : 'img'} aria-label={label}>
      {v && (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden={!onPick}>
          <g transform={`translate(${v.ax * w - v.cx / v.u} ${v.ay * h - v.cy / v.u}) scale(${1 / v.u})`}><Land /></g>
          {hero && [3, 6, 9, 12].map((n) => {
            const r = ringUnits(n) / v.u, [cx, cy] = px([0, 0])
            const t = (252 * Math.PI) / 180, lx = cx + r * Math.sin(t), ly = cy - r * Math.cos(t)
            return <g key={n} className="map-ring"><circle cx={cx} cy={cy} r={r} />{r > 60 && lx > 30 && ly < h - pad.b + 40 && !(hero.avoid && lx < hero.avoid.x && ly < hero.avoid.y) && <text x={lx} y={ly} dy="4">{n} hours</text>}</g>
          })}
          {routes.filter((r) => !r.on).map((r) => <path key={r.stops.join()} className="map-route" d={line(r.stops)} />)}
          {active.map((r) => <g key={r.stops.join()} className="map-live">
            <path className={`map-route-on ${still ? '' : 'draw'}`} pathLength={1} d={line(r.stops)} />
            {!still && <path className="map-plane" d="M9 0-6-6.500-2.500 0-6 6.500z" style={{ offsetPath: `path("${line(r.stops).replace(/ M/g, ' L')}")` }} />}
          </g>)}
          {marks.map(({ a, x, y, side, strong }) => (
            <g key={a.code} className={`map-mark ${strong ? 'strong' : ''} ${a.code === 'DAC' ? 'home' : ''}`} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}
              {...(onPick && a.code !== 'DAC' ? { role: 'button', tabIndex: 0, 'aria-label': `Fly to ${a.city}`, onClick: () => onPick(a.code), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(a.code) } }, onPointerEnter: () => setHover(a.code), onPointerLeave: () => setHover(null) } : {})}>
              {onPick && <circle r="15" fill="transparent" />}
              <circle className="dot" r={strong ? 5.5 : 3.6} />
              {side !== 0 && <text x={side * 10} dy="5" textAnchor={side === 1 ? 'start' : 'end'}>{a.city}</text>}
            </g>
          ))}
        </svg>
      )}
    </div>
  )
}
