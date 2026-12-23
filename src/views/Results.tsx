'use client'
import { useEffect, useMemo, useState } from 'react'
import { airline } from '../data/airlines'
import { airport, isAirport, isDomestic } from '../data/airports'
import { defaultSearch, paxText, SearchPanel, searchUrl, type Search } from '../components/SearchPanel'
import { Fin } from '../components/ui'
import { Tilt } from '../components/Tilt'
import { WorldMap } from '../components/WorldMap'
import { Globe } from '../three/Globe'
import { families, fromPrice, getOffer, priceOffer, searchFlights, type FamilyId, type Offer, type Pax } from '../lib/engine'
import { A, go, qs } from '../lib/router'
import { useStore } from '../lib/store'
import { addDays, clock, daysBetween, fmtDate, fmtDuration, isDate, LAST_DAY, localDate, money, today } from '../lib/time'

const int = (v: string | null, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.parseInt(v ?? '', 10) || 0))
export function readPax(q: URLSearchParams): Pax {
  const adults = int(q.get('a'), 1, 9), children = int(q.get('c'), 0, 9 - adults)
  return { adults, children, infants: int(q.get('i'), 0, adults) }
}
export function readSearch(q: URLSearchParams): Search {
  const d = defaultSearch(), t = today(), end = addDays(t, LAST_DAY)
  const ok = (x: string | null): x is string => isDate(x) && x >= t && x <= end
  const from = isAirport(q.get('from')) ? q.get('from')! : d.from, dep = q.get('d'), ret = q.get('r')
  let to = isAirport(q.get('to')) ? q.get('to')! : d.to
  if (to === from) to = from === 'DXB' ? 'DAC' : 'DXB'
  const depart = ok(dep) ? dep : d.depart
  return { from, to, depart, back: ok(ret) && ret >= depart ? ret : null, pax: readPax(q), cabin: q.get('cab') === 'B' ? 'B' : 'E' }
}
export const stopsOf = (o: Offer) => [o.segments[0]!.from, ...o.segments.map((s) => s.to)]
const hourOf = (o: Offer) => Number(clock(o.segments[0]!.dep, airport(o.from).tz).slice(0, 2))
const BANDS = [['Before 6 am', 0, 6], ['6 am to noon', 6, 12], ['Noon to 6 pm', 12, 18], ['After 6 pm', 18, 24]] as const

export function Times({ o }: { o: Offer }) {
  const a = o.segments[0]!, z = o.segments.at(-1)!, A = airport(a.from), Z = airport(z.to)
  const plus = daysBetween(localDate(a.dep, A.tz), localDate(z.arr, Z.tz))
  return (
    <div className="times">
      <span className="t"><b>{clock(a.dep, A.tz)}</b><small>{A.code}</small></span>
      <span className="t-line"><small>{fmtDuration(o.minutes)}</small><i className={o.segments.length > 1 ? 'one' : ''} /><small>{o.segments.length === 1 ? 'Nonstop' : `Via ${airport(a.to).city}, ${fmtDuration(o.layover)}`}</small></span>
      <span className="t"><b>{clock(z.arr, Z.tz)}{plus !== 0 && <sup>{plus > 0 ? `+${plus}` : plus}</sup>}</b><small>{Z.code}</small></span>
    </div>
  )
}

export default function Results({ query }: { query: URLSearchParams }) {
  const raw = query.toString()
  const s = useMemo(() => readSearch(new URLSearchParams(raw)), [raw])
  const { rules } = useStore()
  const [edit, setEdit] = useState(false), [draft, setDraft] = useState(s)
  const outId = (query.get('out') ?? '').split('~')[0]
  const out = outId ? getOffer(outId) : undefined
  const back = !!(s.back && out && out.from === s.from && out.to === s.to && out.date === s.depart)
  const [from, to, date] = back ? [s.to, s.from, s.back!] : [s.from, s.to, s.depart]
  const [sort, setSort] = useState<'price' | 'time' | 'early'>('price')
  const [direct, setDirect] = useState(false), [bands, setBands] = useState<number[]>([]), [lines, setLines] = useState<string[]>([])
  const [open, setOpen] = useState<string | null>(null), [hot, setHot] = useState<string | null>(null)

  useEffect(() => { setDraft(s); setEdit(false); setOpen(null); setHot(null); setBands([]); setLines([]); setDirect(false); scrollTo(0, 0) }, [s, back])

  const all = useMemo(() => searchFlights(from, to, date, s.cabin).filter((o) => !back || !out || o.segments[0]!.dep > out.segments.at(-1)!.arr + 2 * 3600_000), [from, to, date, s.cabin, back, out])
  const total = (o: Offer, f: FamilyId = 'saver') => priceOffer(o, f, s.pax, rules).total
  const list = useMemo(() => all
    .filter((o) => (!direct || o.segments.length === 1) && (!lines.length || lines.includes(o.airline)) && (!bands.length || bands.some((b) => hourOf(o) >= BANDS[b]![1] && hourOf(o) < BANDS[b]![2])))
    .sort((a, b) => sort === 'price' ? total(a) - total(b) : sort === 'time' ? a.minutes - b.minutes : a.segments[0]!.dep - b.segments[0]!.dep),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [all, direct, lines, bands, sort, rules])
  const cheapest = all.length ? Math.min(...all.map((o) => total(o))) : 0, quickest = all.length ? Math.min(...all.map((o) => o.minutes)) : 0

  const focus = all.find((o) => o.id === (hot ?? open)) ?? list[0]
  const routes = useMemo(() => {
    const seen = new Map<string, string[]>()
    all.forEach((o) => seen.set(stopsOf(o).join(), stopsOf(o)))
    const on = focus ? stopsOf(focus).join() : ''
    const r = [...seen.entries()].map(([k, stops]) => ({ stops, on: k === on }))
    return r.length ? r : [{ stops: [from, to] }]
  }, [all, focus, from, to])

  const strip = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(date, i - 3)).map((d) => ({ d, p: d < (back ? s.depart : today()) ? null : fromPrice(from, to, d, rules, s.cabin) })), [date, from, to, rules, s.cabin, s.depart, back])
  const dateUrl = (d: string) => back ? searchUrl({ ...s, back: d }, query.get('out')!) : searchUrl({ ...s, depart: d, back: s.back && s.back < d ? addDays(d, 7) : s.back })
  const toggle = <T,>(xs: T[], x: T) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x])

  const choose = (o: Offer, f: FamilyId) => {
    if (s.back && !back) go(searchUrl(s, `${o.id}~${f}`))
    else go(`/book?${qs({ o: [...(back ? [query.get('out')!] : []), `${o.id}~${f}`].join(','), a: s.pax.adults, c: s.pax.children || undefined, i: s.pax.infants || undefined })}`)
  }

  return (
    <>
      <section className="rhead">
        <Globe label={`Routes from ${airport(from).city} to ${airport(to).city}`} routes={routes} frame={innerWidth < 900 ? { x: 0.5, y: 0.86, size: 0.4 } : { x: 0.72, y: 0.62, size: 0.72, avoid: { x: Math.min(640, innerWidth * 0.46), y: 400 } }}
          fallback={<WorldMap dark label={`Routes from ${airport(from).city} to ${airport(to).city}`} routes={routes} pad={innerWidth < 900 ? { t: 170, r: 90, b: 40, l: 40 } : { t: 56, r: 130, b: 56, l: Math.min(620, innerWidth * 0.46) }} />} />
        <div className="wrap rhead-in">
          <h1>{airport(from).city} to {airport(to).city}</h1>
          <p>{fmtDate(date, 'long')}. {paxText(s.pax)}, {s.cabin === 'B' ? 'business' : 'economy'}.</p>
          <button className="btn btn-line" aria-expanded={edit} onClick={() => setEdit(!edit)}>{edit ? 'Close search' : 'Change search'}</button>
        </div>
      </section>
      {edit && <div className="wrap redo"><SearchPanel value={draft} onChange={setDraft} onDone={() => setEdit(false)} /></div>}

      <div className="wrap results">
        {back && out && (
          <div className="picked">
            <Fin code={out.airline} /><div><b>Flight out: {fmtDate(out.date)}, {airline(out.airline).name}</b><Times o={out} /></div>
            <A href={searchUrl(s)}>Change flight out</A>
          </div>
        )}
        <nav className="strip" aria-label="Nearby dates">
          {strip.map(({ d, p }) => p === null ? <span key={d} className="off">{fmtDate(d)}<b>No flights</b></span>
            : <A key={d} href={dateUrl(d)} aria-current={d === date ? 'date' : undefined}>{fmtDate(d)}<b>{money(p)}</b></A>)}
        </nav>
        <div className="rcols">
          <aside aria-label="Filters"><details className="filter-box" open={innerWidth >= 900}><summary>Filters{direct || bands.length || lines.length ? ' on' : ''}</summary><div className="filters">
            <fieldset><legend>Stops</legend><label><input type="checkbox" checked={direct} onChange={() => setDirect(!direct)} />Nonstop only</label></fieldset>
            <fieldset><legend>Leaves {airport(from).city}</legend>{BANDS.map(([l], i) => <label key={l}><input type="checkbox" checked={bands.includes(i)} onChange={() => setBands(toggle(bands, i))} />{l}</label>)}</fieldset>
            <fieldset><legend>Airline</legend>{[...new Set(all.map((o) => o.airline))].map((c) => <label key={c}><input type="checkbox" checked={lines.includes(c)} onChange={() => setLines(toggle(lines, c))} />{airline(c).name}</label>)}</fieldset>
          </div></details></aside>
          <section aria-label="Flights">
            <div className="list-head">
              <h2>{s.back ? (back ? 'Choose your flight back' : 'Choose your flight out') : 'Choose your flight'}<small aria-live="polite">{list.length} of {all.length}</small></h2>
              <label className="sort">Sort by<select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="price">Lowest price</option><option value="time">Shortest trip</option><option value="early">Earliest departure</option></select></label>
            </div>
            {!list.length && <div className="empty"><h3>{all.length ? 'No flight fits these filters' : 'No flights on this date'}</h3><p>{all.length ? 'Remove a filter to see the rest.' : s.cabin === 'B' ? 'Business class is not sold on this route that day. Try economy or another date.' : 'Try one of the dates above.'}</p>
              {all.length > 0 && <button className="btn btn-ink" onClick={() => { setBands([]); setLines([]); setDirect(false) }}>Clear filters</button>}</div>}
            <ul className="offers">
              {list.map((o) => {
                const isOpen = open === o.id, t = total(o)
                return (
                  <li key={o.id} className={`offer ${isOpen ? 'open' : ''}`} onPointerEnter={() => setHot(o.id)} onPointerLeave={() => setHot(null)}>
                    <button className="offer-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : o.id)}>
                      <span className="offer-air"><Fin code={o.airline} size={40} /><span><b>{airline(o.airline).name}</b><small>{o.segments.map((x) => x.flight).join(', ')}</small></span></span>
                      <Times o={o} />
                      <span className="offer-price"><b>{money(t)}</b><small>{t === cheapest ? 'Lowest price' : o.minutes === quickest ? 'Shortest trip' : o.seatsLeft < 5 ? `${o.seatsLeft} left at this price` : paxText(s.pax)}</small></span>
                      <span className="offer-cta">{isOpen ? 'Close' : 'See fares'}</span>
                    </button>
                    {isOpen && (
                      <div className="offer-more">
                        <ol className="legs">
                          {o.segments.map((x, i) => (
                            <li key={x.flight}>
                              {i > 0 && <p className="lay">{fmtDuration(o.layover)} in {airport(x.from).city}</p>}
                              <p><b>{clock(x.dep, airport(x.from).tz)} {airport(x.from).city}</b> <span>{airport(x.from).name} ({x.from})</span></p>
                              <p className="fly">{x.flight}, {x.aircraft}, {fmtDuration((x.arr - x.dep) / 60000)}</p>
                              <p><b>{clock(x.arr, airport(x.to).tz)} {airport(x.to).city}</b> <span>{airport(x.to).name} ({x.to})</span></p>
                            </li>
                          ))}
                        </ol>
                        <div className="fams">
                          {families(o).map((f) => (
                            <Tilt key={f.id} max={7}><div className="fam">
                              <h3>{f.name}</h3><p className="fam-price">{money(total(o, f.id))}</p>
                              <ul><li>{f.checkedKg ? `${f.checkedKg} kg checked bag` : 'No checked bag'}</li><li>{f.cabinKg} kg cabin bag</li><li>{f.changeFee ? `${money(f.changeFee)} to change the date` : 'Free date change'}</li><li>{f.refundFee === null ? 'Taxes back if you cancel' : `${money(f.refundFee)} to cancel`}</li></ul>
                              <button className="btn btn-go" aria-label={`Choose ${f.name} on ${o.segments[0]!.flight}`} onClick={() => choose(o, f.id)}>Choose {f.name}</button>
                            </div></Tilt>
                          ))}
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
            {isDomestic(from, to) && list.length > 0 && <p className="note">For flights inside Bangladesh, carry a national ID, passport or birth certificate.</p>}
          </section>
        </div>
      </div>
    </>
  )
}
