'use client'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { airline } from '../data/airlines'
import { airport } from '../data/airports'
import { Fin, StatusTag } from '../components/ui'
import { ONE, priceOffer, searchFlights, type Zone } from '../lib/engine'
import { A, go } from '../lib/router'
import { balanceOf, cancelHold, holdExpired, issue, refund, refundQuote, resetDemo, routeText, setRule, supplierCost, topUp, useStore, type Booking, type Status } from '../lib/store'
import { addDays, fmtDate, fmtStamp, localDate, money, moneyShort, today } from '../lib/time'

const left = (b: Booking) => { const m = Math.max(0, Math.round(((b.holdUntil ?? 0) - Date.now()) / 60000)); return m > 59 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min` }
const TABS = [['', 'Today'], ['bookings', 'Bookings'], ['fares', 'Margins'], ['wallet', 'Wallet']] as const

export default function Console({ parts }: { parts: string[] }) {
  const tab = parts[1] ?? ''
  const s = useStore()
  const waiting = s.bookings.filter((b) => b.status === 'queued' || (b.status === 'held' && !holdExpired(b))).length
  return (
    <div className="con" data-ui>
      <nav className="con-nav" aria-label="Console">
        <p>Agency console</p>
        {TABS.map(([k, l]) => <A key={k} href={k ? `/console/${k}` : '/console'} aria-current={tab === k ? 'page' : undefined}>{l}{k === 'bookings' && waiting > 0 && <span className="count" aria-label={`${waiting} waiting`}>{waiting}</span>}</A>)}
        <button onClick={() => { if (confirm('Reset the demo? Bookings and margins you changed in this browser will be cleared.')) { resetDemo(); go('/console') } }}>Reset demo data</button>
      </nav>
      <div className="con-main">
        {tab === 'bookings' ? <Bookings pnr={parts[2]} /> : tab === 'fares' ? <Margins /> : tab === 'wallet' ? <Wallet /> : <Today />}
      </div>
    </div>
  )
}

const sold = (b: Booking) => b.status === 'ticketed' || b.status === 'queued'

function Today() {
  const s = useStore()
  const days = useMemo(() => Array.from({ length: 14 }, (_, i) => addDays(today(), i - 13)), [])
  const by = (d: string) => s.bookings.filter((b) => sold(b) && localDate(b.createdAt, 'Asia/Dhaka') === d)
  const series = days.map((d) => ({ d, v: by(d).reduce((n, b) => n + b.totals.total, 0), n: by(d).length }))
  const max = Math.max(1, ...series.map((x) => x.v))
  const all = s.bookings.filter((b) => sold(b) && localDate(b.createdAt, 'Asia/Dhaka') >= days[0]!)
  const total = all.reduce((n, b) => n + b.totals.total, 0), kept = all.reduce((n, b) => n + b.totals.fee, 0)
  const todo = s.bookings.filter((b) => b.status === 'queued' || (b.status === 'held' && !holdExpired(b))).sort((a, b) => (a.holdUntil ?? 0) - (b.holdUntil ?? 0))
  const routes = [...all.reduce((m, b) => { const k = `${b.legs[0]!.offer.from} to ${b.legs[0]!.offer.to}`; const r = m.get(k) ?? { v: 0, n: 0 }; r.v += b.totals.total; r.n += b.travellers.length; return m.set(k, r) }, new Map<string, { v: number; n: number }>())].sort((a, b) => b[1].v - a[1].v).slice(0, 5)
  return (
    <>
      <header className="con-head"><h1>{todo.length ? `${todo.length} booking${todo.length > 1 ? 's' : ''} need${todo.length > 1 ? '' : 's'} you` : 'Nothing is waiting'}</h1><p>{fmtDate(today(), 'long')}</p></header>
      <div className="con-two">
        <section className="panel"><h2>Waiting on you</h2>
          {todo.length ? <ul className="todo">{todo.map((b) => <li key={b.pnr}><Fin code={b.legs[0]!.offer.airline} /><div><A href={`/console/bookings/${b.pnr}`}><b>{routeText(b)}</b></A><small>{b.travellers[0]!.first} {b.travellers[0]!.last}, {money(b.totals.total)}</small></div><span className={b.status === 'held' ? 'due' : 'due paid'}>{b.status === 'held' ? `${left(b)} left` : 'Paid'}</span><button className="btn btn-ink btn-s" onClick={() => issue(b.pnr)}>{b.status === 'held' ? 'Take payment' : 'Issue ticket'}</button></li>)}</ul> : <p className="note">New holds and paid tickets show up here.</p>}
        </section>
        <section className="panel"><h2>Wallet</h2><p className="figure">{money(balanceOf(s))}</p><p className="note">Tickets are paid to suppliers from this balance. If it runs short, paid bookings wait here until you deposit.</p><A href={'/console/wallet'}>See deposits and payments</A></section>
      </div>
      <section className="panel"><div className="panel-h"><h2>Sold in 14 days</h2><p><b>{money(total)}</b> from customers, <b>{money(kept)}</b> kept by you</p></div>
        <div className="chart" role="img" aria-label={`Daily sales. Highest ${money(max)}.`}>{series.map((x) => <div key={x.d} title={`${fmtDate(x.d)}: ${money(x.v)}, ${x.n} booking${x.n === 1 ? '' : 's'}`}><span>{x.v ? moneyShort(x.v) : ''}</span><i style={{ height: `${(x.v / max) * 100}%` }} /><small>{+x.d.slice(8)}</small></div>)}</div>
      </section>
      <section className="panel"><h2>Top routes in 14 days</h2><table className="grid"><thead><tr><th>Route</th><th className="n">Travellers</th><th className="n">Sales</th></tr></thead><tbody>{routes.map(([k, r]) => <tr key={k}><td><b>{k}</b></td><td className="n">{r.n}</td><td className="n">{money(r.v)}</td></tr>)}</tbody></table></section>
    </>
  )
}

const FILTERS: [Status | 'all', string][] = [['all', 'All'], ['held', 'On hold'], ['queued', 'To issue'], ['ticketed', 'Ticketed'], ['refunded', 'Refunded'], ['cancelled', 'Cancelled']]
function Bookings({ pnr }: { pnr?: string }) {
  const { bookings } = useStore()
  const [f, setF] = useState<Status | 'all'>('all'), [q, setQ] = useState('')
  const k = q.trim().toLowerCase()
  const rows = bookings.filter((b) => (f === 'all' || b.status === f) && (!k || `${b.pnr} ${b.travellers.map((t) => `${t.first} ${t.last}`).join(' ')} ${routeText(b)} ${b.legs[0]!.offer.from} ${b.legs[0]!.offer.to}`.toLowerCase().includes(k)))
  const cur = bookings.find((b) => b.pnr === pnr)
  return (
    <>
      <header className="con-head"><h1>Bookings</h1><input type="search" aria-label="Search bookings" placeholder="Reference, name or city" value={q} onChange={(e) => setQ(e.target.value)} /></header>
      <div className="tabs" role="group" aria-label="Status">{FILTERS.map(([v, l]) => <button key={v} aria-pressed={f === v} onClick={() => setF(v)}>{l} <small>{v === 'all' ? bookings.length : bookings.filter((b) => b.status === v).length}</small></button>)}</div>
      <div className={`book-split ${cur ? 'has' : ''}`}>
        <div className="panel flush scroll-x" tabIndex={0} role="region" aria-label="Bookings">
          <table className="grid rows">
            <thead><tr><th>Booking</th><th>Traveller</th><th>Route</th><th>Flies</th><th>Status</th><th className="n">Customer pays</th><th className="n">You keep</th></tr></thead>
            <tbody>{rows.map((b) => { const o = b.legs[0]!.offer; return (
              <tr key={b.pnr} className={b.pnr === pnr ? 'cur' : ''} onClick={() => go(`/console/bookings/${b.pnr}`)}>
                <td><A href={`/console/bookings/${b.pnr}`}><b>{b.pnr}</b></A></td><td>{b.travellers[0]!.first} {b.travellers[0]!.last}{b.travellers.length > 1 && ` +${b.travellers.length - 1}`}</td>
                <td><span className="with-fin"><Fin code={o.airline} size={22} />{o.from} to {o.to}{b.legs.length > 1 && ', return'}</span></td><td>{fmtDate(o.date, 'short')}</td><td><StatusTag status={b.status} expired={holdExpired(b)} /></td><td className="n">{money(b.totals.total)}</td><td className="n">{money(b.totals.fee)}</td>
              </tr>) })}</tbody>
          </table>
          {!rows.length && <p className="none">No booking matches. Clear the search or pick another status.</p>}
        </div>
        {cur && <Detail b={cur} />}
      </div>
    </>
  )
}

function Detail({ b }: { b: Booking }) {
  const [sure, setSure] = useState(false)
  useEffect(() => { setSure(false); if (innerWidth < 1200) document.getElementById('detail')?.scrollIntoView({ block: 'start' }) }, [b.pnr])
  const o = b.legs[0]!.offer, r = refundQuote(b), short = b.status === 'queued' || b.status === 'held'
  return (
    <aside className="panel detail" id="detail" aria-label={`Booking ${b.pnr}`}>
      <div className="panel-h"><h2>{b.pnr}</h2><A href={'/console/bookings'} aria-label="Close booking">Close</A></div>
      <p><StatusTag status={b.status} expired={holdExpired(b)} />{b.status === 'held' && !holdExpired(b) && <span className="due"> {left(b)} left</span>}</p>
      <p><b>{routeText(b)}</b><br />{b.legs.map((l) => `${airline(l.offer.airline).name} ${l.offer.segments.map((x) => x.flight).join(', ')}, ${fmtDate(l.offer.date)}`).join(' and ')}</p>
      <ul>{b.travellers.map((t, i) => <li key={i}>{t.title} {t.first} {t.last}{b.tickets[i] && <small>{b.tickets[i]}</small>}</li>)}</ul>
      <dl><div><dt>Customer pays</dt><dd>{money(b.totals.total)}</dd></div><div><dt>Supplier cost</dt><dd>{money(supplierCost(b.totals))}</dd></div><div className="sum-total"><dt>You keep</dt><dd>{money(b.totals.fee)}</dd></div><div><dt>Paid by</dt><dd>{b.method}</dd></div><div><dt>Came from</dt><dd>{b.channel}</dd></div><div><dt>Booked</dt><dd>{fmtStamp(b.createdAt)}</dd></div></dl>
      <div className="acts">
        {short && !holdExpired(b) && <button className="btn btn-go" onClick={() => issue(b.pnr)}>{b.status === 'held' ? 'Take payment and issue' : 'Issue ticket'}</button>}
        {b.status === 'held' && !holdExpired(b) && <button className="btn btn-soft" onClick={() => cancelHold(b.pnr)}>Release hold</button>}
        {(b.status === 'ticketed') && o.segments[0]!.dep > Date.now() && !sure && <button className="btn btn-soft" onClick={() => setSure(true)}>Refund</button>}
        <A className="btn btn-soft" href={`/trip/${b.pnr}`}>Open ticket</A>
      </div>
      {b.status === 'queued' && <p className="note">The wallet was short when this was paid. Deposit first if the button does not issue it.</p>}
      {sure && b.status === 'ticketed' && <div className="sure"><p>The customer gets {money(r.amount)}. The airline keeps {money(r.penalty)} and you keep your {money(b.totals.fee)} fee.</p><button className="btn btn-go" onClick={() => refund(b.pnr)}>Refund {money(r.amount)}</button> <button className="btn btn-soft" onClick={() => setSure(false)}>Cancel</button></div>}
    </aside>
  )
}

const ZONES: [Zone, string, string, string][] = [['domestic', 'Inside Bangladesh', 'DAC', 'CXB'], ['regional', 'Up to 4,200 km', 'DAC', 'DXB'], ['longhaul', 'Further than 4,200 km', 'DAC', 'LHR']]
function Margins() {
  const { rules } = useStore()
  const date = addDays(today(), 21)
  return (
    <>
      <header className="con-head"><h1>Margins</h1><p>Added on top of the supplier fare as a service fee. The website uses the new price at once.</p></header>
      <div className="zones">{ZONES.map(([z, name, a, b]) => {
        const o = searchFlights(a, b, date).find((x) => x.segments.length === 1) ?? searchFlights(a, b, date)[0]
        const p = o ? priceOffer(o, 'saver', ONE, rules) : null, r = rules[z]
        return (
          <section key={z} className="panel zone"><h2>{name}</h2>
            <div className="zone-in">
              <div className="inp"><label htmlFor={`${z}p`}>Percent of fare</label><input id={`${z}p`} type="number" min={0} max={25} step={0.5} value={r.pct} onChange={(e) => setRule(z, { ...r, pct: +e.target.value })} /></div>
              <div className="inp"><label htmlFor={`${z}f`}>Plus taka per seat</label><input id={`${z}f`} type="number" min={0} max={20000} step={50} value={r.flat} onChange={(e) => setRule(z, { ...r, flat: +e.target.value })} /></div>
            </div>
            <input type="range" aria-label={`${name}, percent of fare`} min={0} max={15} step={0.5} value={Math.min(15, r.pct)} onChange={(e) => setRule(z, { ...r, pct: +e.target.value })} />
            {p && o && <>
              <div className="split" aria-hidden="true"><i style={{ flexGrow: p.net + p.tax }} /><i style={{ flexGrow: p.fee }} /></div>
              <dl><div><dt>{airport(a).city} to {airport(b).city}, supplier cost</dt><dd>{money(p.net + p.tax)}</dd></div><div><dt>You keep</dt><dd>{money(p.fee)}</dd></div><div className="sum-total"><dt>Customer pays</dt><dd aria-live="polite">{money(p.total)}</dd></div></dl>
              <A href={`/search?from=${a}&to=${b}&d=${date}&a=1`}>See it on the website</A></>}
          </section>)
      })}</div>
    </>
  )
}

function Wallet() {
  const s = useStore()
  const [amt, setAmt] = useState('200000')
  const n = Number(amt), ok = n > 0 && n <= 5_000_000
  let run = balanceOf(s)
  const rows = s.ledger.map((r) => { const after = run; run -= r.amount; return { ...r, after } })
  return (
    <>
      <header className="con-head"><h1>{money(balanceOf(s))} in the wallet</h1></header>
      <form className="panel dep" onSubmit={(e: FormEvent) => { e.preventDefault(); if (ok) topUp(n) }}>
        <div className="inp"><label htmlFor="dep">Deposit in taka</label><input id="dep" type="number" min={1} max={5000000} value={amt} onChange={(e) => setAmt(e.target.value)} aria-invalid={!ok} aria-describedby="dep-n" /></div>
        <button className="btn btn-ink" disabled={!ok}>Add deposit</button><p className="note" id="dep-n">Up to ৳50,00,000 at a time. Demo money only.</p>
      </form>
      <div className="panel flush scroll-x" tabIndex={0} role="region" aria-label="Wallet history"><table className="grid"><thead><tr><th>When</th><th>What</th><th>Booking</th><th className="n">Amount</th><th className="n">Balance after</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td>{fmtStamp(r.at)}</td><td>{r.text}</td><td>{r.pnr && <A href={`/console/bookings/${r.pnr}`}>{r.pnr}</A>}</td><td className={`n ${r.amount > 0 ? 'plus' : ''}`}>{r.amount > 0 ? '+' : ''}{money(r.amount)}</td><td className="n">{money(r.after)}</td></tr>)}</tbody></table></div>
    </>
  )
}
