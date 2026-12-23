'use client'
import { useState } from 'react'
import { airline } from '../data/airlines'
import { airport } from '../data/airports'
import { family } from '../lib/engine'
import type { Booking } from '../lib/store'
import { clock, fmtDate, localDate } from '../lib/time'
import { Tilt } from './Tilt'
import { Fin } from './ui'
import { WorldMap } from './WorldMap'

/** A two-sided boarding card. The front carries the flight, the back carries the route. Always marked as a sample. */
export function Pass({ b }: { b: Booking }) {
  const [back, setBack] = useState(false)
  const l = b.legs[0]!, o = l.offer, s = o.segments[0]!, z = o.segments.at(-1)!, A = airport(s.from), Z = airport(z.to), a = airline(o.airline), t = b.travellers[0]!, f = family(o, l.family)
  const facts: [string, string][] = [['Date', fmtDate(localDate(s.dep, A.tz), 'short')], ['Leaves', clock(s.dep, A.tz)], ['Arrives', clock(z.arr, Z.tz)], ['Seat', b.seats['0-0']?.[0] || 'At check-in']]
  return (
    <div className="pass-box">
      <Tilt max={14} className={`pass-tilt ${back ? 'over' : ''}`}>
        <div className="pass" style={{ '--air': a.color, '--air2': a.color2 } as React.CSSProperties}>
          <div className="pass-face pass-front" aria-hidden={back}>
            <header><Fin code={o.airline} size={34} /><b>{a.name}</b><span>{o.segments.map((x) => x.flight).join(', ')}</span></header>
            <div className="pass-route"><b>{A.code}</b><i /><b>{Z.code}</b><span>{A.city}</span><span>{Z.city}</span></div>
            <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            <footer><span><small>Traveller</small>{t.first} {t.last}</span><span><small>Reference</small>{b.pnr}</span><strong>Sample</strong></footer>
          </div>
          <div className="pass-face pass-back" aria-hidden={!back}>
            <WorldMap dark still label={`Route from ${A.city} to ${Z.city}`} routes={[{ stops: [s.from, ...o.segments.map((x) => x.to)], on: true }]} pad={{ t: 50, r: 90, b: 90, l: 60 }} />
            <p>{f.name}, {f.checkedKg ? `${f.checkedKg} kg checked bag` : 'no checked bag'}, {f.cabinKg} kg cabin bag <strong>Sample</strong></p>
          </div>
        </div>
      </Tilt>
      <button className="btn btn-line" aria-pressed={back} onClick={() => setBack(!back)}>{back ? 'Show the front' : 'Turn the card over'}</button>
    </div>
  )
}
