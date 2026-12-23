'use client'
import { useMemo, useState } from 'react'
import { airport } from '../data/airports'
import { defaultSearch, SearchPanel, searchUrl, type Search } from '../components/SearchPanel'
import { Fin, StatusTag, useReveal, useSize } from '../components/ui'
import { Tilt } from '../components/Tilt'
import { WorldMap } from '../components/WorldMap'
import { airline, AIRLINES } from '../data/airlines'
import { dayFares, families, fromPrice, ONE, priceOffer, searchFlights, type FamilyId } from '../lib/engine'
import { A } from '../lib/router'
import { holdExpired, useStore } from '../lib/store'
import { addDays, clock, fmtDate, fmtDuration, money, moneyShort, today } from '../lib/time'
import { Globe } from '../three/Globe'
import { Hangar } from '../three/Hangar'
import { Luggage } from '../three/Luggage'

const PLACES = [
  { code: 'JED', img: 'jed', alt: 'Pilgrims around the Kaaba in Makkah', title: 'Jeddah, for Umrah', cls: 'p-a', w: 1500, h: 1052 },
  { code: 'KUL', img: 'kul', alt: 'The Petronas Towers lit up at night', title: 'Kuala Lumpur', cls: 'p-b', w: 1000, h: 1333 },
  { code: 'CXB', img: 'cxb', alt: "Red parasols along the sand at Cox's Bazar", title: "Cox's Bazar", cls: 'p-c', w: 1600, h: 923 },
  { code: 'DXB', img: 'dxb', alt: 'Dubai skyline with the Burj Khalifa', title: 'Dubai', cls: 'p-d', w: 1500, h: 1000 },
  { code: 'KTM', img: 'ktm', alt: 'Prayer flags on the Boudhanath stupa', title: 'Kathmandu', cls: 'p-e', w: 1300, h: 867 },
  { code: 'ZYL', img: 'zyl', alt: 'Tea growing on a hillside in Sreemangal', title: 'Sylhet and the tea hills', cls: 'p-f', w: 1200, h: 900 },
]

export default function Home() {
  const [s, setS] = useState<Search>(defaultSearch)
  const { rules, bookings } = useStore()
  const [now] = useState(Date.now), [fare, setFare] = useState<FamilyId>('classic'), [line, setLine] = useState('PDM')
  const [heroRef, size] = useSize<HTMLDivElement>()
  useReveal()
  const small = size.w > 0 && size.w < 900
  const best = useMemo(() => searchFlights(s.from, s.to, s.depart, s.cabin)[0], [s.from, s.to, s.depart, s.cabin])
  const stops = best ? [best.segments[0]!.from, ...best.segments.map((x) => x.to)] : [s.from, s.to]
  const offerPrice = best ? priceOffer(best, 'saver', ONE, rules).total : null

  const start = addDays(today(), 3)
  const days = useMemo(() => dayFares(s.from, s.to, start, 35, rules), [s.from, s.to, start, rules])
  const priced = days.filter((d): d is { date: string; price: number } => d.price !== null)
  const lo = priced.reduce((a, b) => (b.price < a.price ? b : a), priced[0] ?? { date: start, price: 0 })
  const hi = priced.reduce((a, b) => (b.price > a.price ? b : a), priced[0] ?? { date: start, price: 0 })
  const from = airport(s.from).city, to = airport(s.to).city

  const sample = useMemo(() => searchFlights('DAC', 'JED', addDays(today(), 30)).find((o) => o.segments.length === 1), [])
  const liner = useMemo(() => {
    const a = airline(line), date = addDays(today(), 21)
    return (a.hub === 'DAC' ? a.network : [a.hub]).flatMap((to) => searchFlights('DAC', to, date).filter((o) => o.airline === line && o.segments.length === 1))
      .map((o) => ({ o, price: priceOffer(o, 'saver', ONE, rules).total })).sort((x, y) => x.price - y.price)[0]
  }, [line, rules])
  const picked = sample && families(sample).find((f) => f.id === fare)
  const recent = bookings.slice(0, 5)

  const col = (id: FamilyId) => ({ className: fare === id ? 'at' : undefined, onClick: () => setFare(id) })

  return (
    <>
      <section className="hero" ref={heroRef}>
        <div className="hero-text">
          <h1>Fly from Dhaka to anywhere</h1>
          <p>Compare fares in taka, choose your seat, then pay now or hold the ticket for 24 hours.</p>
          {offerPrice !== null && best && (
            <A className="hero-fare" href={searchUrl(s)}>
              <span>{from} to {to}, {fmtDate(s.depart)}</span>
              <b>from {money(offerPrice)}</b>
              <span>{fmtDuration(best.minutes)}, {best.segments.length === 1 ? 'nonstop' : `via ${airport(best.segments[0]!.to).city}`}</span>
            </A>
          )}
        </div>
        <div className="hero-map">
          <Globe auto label="Globe of flights from Dhaka. Choose a city to fly there." routes={[{ stops, on: true }]} onPick={(c) => setS({ ...s, from: s.from === c ? 'DAC' : s.from, to: c })}
            frame={small ? { x: 0.5, y: 0.5, size: 0.35 } : size.w < 1240 ? { x: 0.8, y: 0.4, size: 0.36, avoid: { x: 430, y: 480 } } : { x: 0.735, y: 0.45, size: 0.44, avoid: { x: Math.min(560, size.w * 0.4), y: 480 } }}
            fallback={<WorldMap dark label="Map of flights from Dhaka. Choose a city to set your destination." routes={[{ stops, on: true }]} onPick={(c) => setS({ ...s, from: s.from === c ? 'DAC' : s.from, to: c })}
              pad={small ? { t: 30, r: 60, b: 30, l: 60 } : { t: 60, r: 110, b: 190, l: size.w * 0.4 }} hero={small ? { ax: 0.52, ay: 0.46, span: 1050 } : { ax: 0.665, ay: 0.47, span: 2050, avoid: { x: Math.min(620, size.w * 0.42), y: 470 } }} />} />
        </div>
        <p className="hero-note">It is {clock(now, 'Asia/Dhaka')} in Dhaka. The dark side of this globe is where it is night right now.</p>
        <SearchPanel value={s} onChange={setS} />
      </section>

      <section className="wrap days" aria-labelledby="days-h">
        <div className="days-head" data-rise>
          <h2 id="days-h">Move the date, keep the difference</h2>
          <p>{from} to {to} over the next five weeks. Fly on {fmtDate(lo.date)} instead of {fmtDate(hi.date)} and one adult saves <b>{money(hi.price - lo.price)}</b>.</p>
        </div>
        <div className="bars" data-rise>
          {days.map((d) => {
            const p = d.price ?? 0, k = hi.price > lo.price ? (p - lo.price) / (hi.price - lo.price) : 0
            const dow = new Date(d.date).getUTCDay()
            return (
              <A key={d.date} className={`bar ${d.date === lo.date ? 'low' : ''} ${dow === 0 ? 'week' : ''}`} href={searchUrl({ ...s, depart: d.date, back: null })} aria-label={`${fmtDate(d.date, 'long')}, from ${money(p)}`}>
                <span className="bar-fill" style={{ height: `${22 + k * 70}%` }}><span className="bar-price">{moneyShort(p)}</span></span>
                <span className="bar-day">{Number(d.date.slice(8))}</span>
                <span className="bar-dow">{fmtDate(d.date, 'dow').slice(0, 2)}</span>
              </A>
            )
          })}
        </div>
      </section>

      <section className="wrap places" aria-labelledby="places-h">
        <h2 id="places-h" data-rise>Six places to start with</h2>
        <div className="places-grid">
          {PLACES.map((p) => {
            const date = addDays(today(), 28), price = fromPrice('DAC', p.code, date, rules)
            const direct = searchFlights('DAC', p.code, date).find((o) => o.segments.length === 1)
            return (
              <div key={p.code} className={`place-box ${p.cls}`} data-rise><Tilt max={p.cls === 'p-c' ? 4 : 8}><A className="place" href={searchUrl({ ...defaultSearch(), to: p.code, depart: date })}>
                <span className="place-img"><img src={`/img/${p.img}.webp`} alt={p.alt} width={p.w} height={p.h} loading="lazy" /></span>
                <span className="place-t"><b>{p.title}</b><span>{direct ? `${fmtDuration(direct.minutes)} nonstop` : 'One stop'}</span></span>
                <span className="place-p">from {money(price ?? 0)}</span>
              </A></Tilt></div>
            )
          })}
        </div>
      </section>

      <section className="hangar" aria-labelledby="hangar-h">
        <div className="wrap">
          <h2 id="hangar-h" data-rise>Ten airlines in one search</h2>
          <div className="hangar-in">
            <div className="liner-list" role="group" aria-label="Airline">{AIRLINES.map((a) => <button key={a.code} aria-pressed={line === a.code} onClick={() => setLine(a.code)}><Fin code={a.code} size={26} />{a.name}</button>)}</div>
            <Hangar code={line} />
            <div className="liner" aria-live="polite">
              <h3>{airline(line).name}</h3>
              <dl><div><dt>Home airport</dt><dd>{airport(airline(line).hub).city}</dd></div><div><dt>Cities served</dt><dd>{airline(line).network.length + 1}</dd></div>{liner && <div><dt>Lowest from Dhaka</dt><dd>{money(liner.price)}</dd></div>}</dl>
              {liner && <A className="btn btn-ink" href={searchUrl({ ...defaultSearch(), to: liner.o.to, depart: liner.o.date })}>Fly to {airport(liner.o.to).city}</A>}
            </div>
          </div>
        </div>
      </section>

      {sample && (
        <section className="fares" aria-labelledby="fares-h">
          <div className="fares-img">{picked && <Luggage kg={picked.checkedKg} cabin={picked.cabinKg} />}</div>
          <div className="fares-body">
            <h2 id="fares-h" data-rise>See the change fee before you pay</h2>
            <p data-rise>Every flight has three fares. This is {fmtDate(sample.date)}, Dhaka to Jeddah, one adult.</p>
            <div className="scroll-x" data-rise tabIndex={0} role="region" aria-label="Fare comparison">
              <table className="fare-table">
                <thead><tr><td />{families(sample).map((f) => <th key={f.id} scope="col"><button aria-pressed={fare === f.id} onClick={() => setFare(f.id)}>{f.name}</button></th>)}</tr></thead>
                <tbody>
                  <tr className="big"><th scope="row">Total price</th>{families(sample).map((f) => <td key={f.id} {...col(f.id)}>{money(priceOffer(sample, f.id, ONE, rules).total)}</td>)}</tr>
                  <tr><th scope="row">Checked bag</th>{families(sample).map((f) => <td key={f.id} {...col(f.id)}>{f.checkedKg ? `${f.checkedKg} kg` : 'None'}</td>)}</tr>
                  <tr><th scope="row">Cabin bag</th>{families(sample).map((f) => <td key={f.id} {...col(f.id)}>{f.cabinKg} kg</td>)}</tr>
                  <tr><th scope="row">Change the date</th>{families(sample).map((f) => <td key={f.id} {...col(f.id)}>{f.changeFee ? money(f.changeFee) : 'Free'}</td>)}</tr>
                  <tr><th scope="row">Cancel the ticket</th>{families(sample).map((f) => <td key={f.id} {...col(f.id)}>{f.refundFee === null ? 'Taxes back only' : `${money(f.refundFee)} fee`}</td>)}</tr>
                </tbody>
              </table>
            </div>
            <A className="btn btn-ink" data-rise href={searchUrl({ ...defaultSearch(), to: 'JED', depart: sample.date })}>See Jeddah flights</A>
          </div>
        </section>
      )}

      <section className="desk" aria-labelledby="desk-h">
        <div className="wrap desk-in">
          <div className="desk-text" data-rise>
            <h2 id="desk-h">The agency desk behind the website</h2>
            <p>Every booking lands here with its supplier cost, your margin and the time left on the hold. Change the margin and the website price changes with it.</p>
            <A className="btn btn-line" href={'/console'}>Open the agency console</A>
          </div>
          <div className="desk-ui" data-ui data-rise>
            <div className="scroll-x" tabIndex={0} role="region" aria-label="Latest bookings">
              <table className="grid">
                <thead><tr><th>Booking</th><th>Route</th><th>Status</th><th className="n">Customer pays</th><th className="n">You keep</th></tr></thead>
                <tbody>{recent.map((b) => { const o = b.legs[0]!.offer; return (
                  <tr key={b.pnr}><td><b>{b.pnr}</b></td><td><span className="with-fin"><Fin code={o.airline} size={22} />{o.from} to {o.to}</span></td><td><StatusTag status={b.status} expired={holdExpired(b)} /></td><td className="n">{money(b.totals.total)}</td><td className="n">{money(b.totals.fee)}</td></tr>
                ) })}</tbody>
              </table>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap faq" aria-labelledby="faq-h">
        <h2 id="faq-h" data-rise>Before you book</h2>
        <div data-rise>
          {[
            ['Can I hold a fare without paying?', 'Yes, if the flight leaves more than three days from now. The hold lasts 24 hours at the price you saw. If you do nothing it ends by itself and costs nothing.'],
            ['Whose name goes on the ticket?', 'The name exactly as printed in the passport, or on the national ID for flights inside Bangladesh. Use the English spelling. Airlines rarely allow a name change after the ticket is issued.'],
            ['How long must my passport be valid?', 'Many countries ask for six months from the day you travel, so the form will not accept a passport that ends sooner.'],
            ['What do I get back if I cancel?', 'Open My booking and the exact amount is shown before you confirm: fare minus the cancellation fee of your fare, plus all taxes.'],
          ].map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </div>
      </section>
    </>
  )
}
