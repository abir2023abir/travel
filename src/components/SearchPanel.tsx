'use client'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { airport, AIRPORTS } from '../data/airports'
import { dayFares, type Cabin, type Pax } from '../lib/engine'
import { go, qs } from '../lib/router'
import { useStore } from '../lib/store'
import { addDays, daysBetween, fmtDate, LAST_DAY, moneyShort, today } from '../lib/time'
import { Popover, Stepper } from './ui'

export type Search = { from: string; to: string; depart: string; back: string | null; pax: Pax; cabin: Cabin }
export const searchUrl = (s: Search, out?: string) => `/search?${qs({ from: s.from, to: s.to, d: s.depart, r: s.back ?? undefined, a: s.pax.adults, c: s.pax.children || undefined, i: s.pax.infants || undefined, cab: s.cabin === 'B' ? 'B' : undefined, out })}`
export const paxText = (p: Pax) => { const n = p.adults + p.children + p.infants; return `${n} traveller${n > 1 ? 's' : ''}` }

function AirportList({ exclude, onPick }: { exclude: string; onPick: (c: string) => void }) {
  const [q, setQ] = useState(''), [at, setAt] = useState(0)
  const input = useRef<HTMLInputElement>(null), list = useRef<HTMLUListElement>(null)
  useEffect(() => { input.current?.focus() }, [])
  const hits = useMemo(() => {
    const k = q.trim().toLowerCase()
    const rows = AIRPORTS.filter((a) => a.code !== exclude && (!k || `${a.city} ${a.code} ${a.country} ${a.name}`.toLowerCase().includes(k)))
    return k ? rows.sort((a, b) => Number(b.code.toLowerCase() === k) - Number(a.code.toLowerCase() === k)) : rows
  }, [q, exclude])
  useEffect(() => { list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }) }, [at])
  return (
    <div className="picker">
      <input ref={input} role="combobox" aria-expanded="true" aria-controls="airport-list" aria-activedescendant={hits[at] ? `ap-${hits[at].code}` : undefined} aria-label="Search city, airport or code" placeholder="City, airport or code" value={q} autoComplete="off"
        onChange={(e) => { setQ(e.target.value); setAt(0) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(hits.length - 1, at + 1)) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, at - 1)) }
          else if (e.key === 'Enter') { e.preventDefault(); const h = hits[at]; if (h) onPick(h.code) }
        }} />
      <ul id="airport-list" role="listbox" aria-label="Airports" ref={list}>
        {hits.map((a, i) => (
          <li key={a.code} id={`ap-${a.code}`} role="option" aria-selected={i === at} onPointerMove={() => setAt(i)} onClick={() => onPick(a.code)}>
            <span><b>{a.city}</b><small>{a.name}, {a.country}</small></span><b>{a.code}</b>
          </li>
        ))}
        {!hits.length && <li className="none">No airport matches “{q}”. Try a city name.</li>}
      </ul>
    </div>
  )
}

function Calendar({ value, min, from, to, cabin, onPick }: { value: string; min: string; from: string; to: string; cabin: Cabin; onPick: (d: string) => void }) {
  const { rules } = useStore()
  const [month, setMonth] = useState(value.slice(0, 7))
  const first = `${month}-01`
  const days = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate()
  const lead = new Date(first).getUTCDay()
  const max = addDays(today(), LAST_DAY)
  const fares = useMemo(() => dayFares(from, to, first, days, rules, cabin), [from, to, first, days, rules, cabin])
  const known = fares.filter((f) => f.date >= min).map((f) => f.price).filter((p): p is number => p !== null)
  const low = known.length ? Math.min(...known) : 0
  const shift = (n: number) => { const d = new Date(first); d.setUTCMonth(d.getUTCMonth() + n); setMonth(d.toISOString().slice(0, 7)) }
  return (
    <div className="cal">
      <div className="cal-head">
        <button type="button" aria-label="Previous month" disabled={month <= min.slice(0, 7)} onClick={() => shift(-1)}>←</button>
        <b aria-live="polite">{fmtDate(first, 'month')}</b>
        <button type="button" aria-label="Next month" disabled={month >= max.slice(0, 7)} onClick={() => shift(1)}>→</button>
      </div>
      <div className="cal-grid">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => <span key={d} className="cal-dow">{d}</span>)}
        {fares.map((f, i) => (
          <button type="button" key={f.date} style={i ? undefined : { gridColumnStart: lead + 1 }} disabled={f.date < min || f.date > max} aria-pressed={f.date === value}
            aria-label={`${fmtDate(f.date, 'long')}${f.price ? `, from ${f.price} taka` : ''}`} className={f.price === low ? 'low' : ''} onClick={() => onPick(f.date)}>
            {i + 1}<small>{f.date >= min && f.price ? moneyShort(f.price) : ' '}</small>
          </button>
        ))}
      </div>
      <p className="cal-note">Lowest one-way fare per adult, in thousand taka.</p>
    </div>
  )
}

export function SearchPanel({ value: s, onChange, onDone }: { value: Search; onChange: (s: Search) => void; onDone?: () => void }) {
  const set = (p: Partial<Search>) => {
    const n = { ...s, ...p }
    if (n.back && n.back < n.depart) n.back = addDays(n.depart, 7)
    onChange(n)
  }
  const F = airport(s.from), T = airport(s.to)
  const submit = (e: FormEvent) => { e.preventDefault(); go(searchUrl(s)); onDone?.() }
  const seated = s.pax.adults + s.pax.children
  return (
    <form className="search" onSubmit={submit} aria-label="Search flights">
      <fieldset className="trip">
        <legend className="sr">Trip type</legend>
        <label><input type="radio" name="trip" checked={!s.back} onChange={() => set({ back: null })} />One way</label>
        <label><input type="radio" name="trip" checked={!!s.back} onChange={() => set({ back: addDays(s.depart, 7) })} />Return</label>
      </fieldset>
      <div className="search-row">
        <Popover className="f-from" label="From" value={F.city} sub={F.code}>{(close) => <AirportList exclude={s.to} onPick={(c) => { set({ from: c }); close() }} />}</Popover>
        <button type="button" className="swap" aria-label="Swap from and to" onClick={() => set({ from: s.to, to: s.from })}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M1 5.500h13M10.500 2 14 5.500 10.500 9M17 12.500H4M7.500 9 4 12.500 7.500 16" fill="none" stroke="currentColor" strokeWidth="1.800" /></svg>
        </button>
        <Popover className="f-to" label="To" value={T.city} sub={T.code}>{(close) => <AirportList exclude={s.from} onPick={(c) => { set({ to: c }); close() }} />}</Popover>
        <Popover className="f-dep" label="Depart" value={fmtDate(s.depart)} wide>{(close) => <Calendar value={s.depart} min={today()} from={s.from} to={s.to} cabin={s.cabin} onPick={(d) => { set({ depart: d }); close() }} />}</Popover>
        {s.back && <Popover className="f-ret" label="Return" value={fmtDate(s.back)} sub={`${daysBetween(s.depart, s.back)} nights`} wide>{(close) => <Calendar value={s.back!} min={s.depart} from={s.to} to={s.from} cabin={s.cabin} onPick={(d) => { set({ back: d }); close() }} />}</Popover>}
        <Popover className="f-pax" label="Travellers" value={paxText(s.pax)} sub={s.cabin === 'B' ? 'Business' : 'Economy'}>
          {(close) => (
            <div className="pax">
              <Stepper label="Adults" note="12 and over" value={s.pax.adults} min={1} max={9 - s.pax.children} onChange={(n) => set({ pax: { ...s.pax, adults: n, infants: Math.min(s.pax.infants, n) } })} />
              <Stepper label="Children" note="2 to 11" value={s.pax.children} min={0} max={9 - s.pax.adults} onChange={(n) => set({ pax: { ...s.pax, children: n } })} />
              <Stepper label="Infants" note="Under 2, on a lap" value={s.pax.infants} min={0} max={s.pax.adults} onChange={(n) => set({ pax: { ...s.pax, infants: n } })} />
              {seated >= 9 && <p className="note">Nine seats is the most one booking can hold.</p>}
              <fieldset className="trip"><legend className="sr">Cabin</legend>
                <label><input type="radio" name="cabin" checked={s.cabin === 'E'} onChange={() => set({ cabin: 'E' })} />Economy</label>
                <label><input type="radio" name="cabin" checked={s.cabin === 'B'} onChange={() => set({ cabin: 'B' })} />Business</label>
              </fieldset>
              <button type="button" className="btn btn-ink" onClick={close}>Done</button>
            </div>
          )}
        </Popover>
        <button className="btn btn-go">Search flights</button>
      </div>
    </form>
  )
}
export const defaultSearch = (): Search => ({ from: 'DAC', to: 'DXB', depart: addDays(today(), 21), back: null, pax: { adults: 1, children: 0, infants: 0 }, cabin: 'E' })
