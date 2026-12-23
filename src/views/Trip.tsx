'use client'
import { useState, type FormEvent } from 'react'
import { airline } from '../data/airlines'
import { airport } from '../data/airports'
import { Fin, StatusTag } from '../components/ui'
import { Pass } from '../components/Pass'
import { family } from '../lib/engine'
import { A, go } from '../lib/router'
import { cancelHold, holdExpired, issue, refund, refundQuote, routeText, useStore, type Booking } from '../lib/store'
import { clock, daysBetween, fmtDate, fmtDuration, fmtStamp, localDate, money } from '../lib/time'

const headline = (b: Booking) => holdExpired(b) ? 'This hold has ended' : { held: 'Your fare is on hold', queued: 'Paid, and the ticket is on its way', ticketed: 'Your ticket is ready', cancelled: 'This hold was cancelled', refunded: 'This ticket was refunded' }[b.status]
const subline = (b: Booking) => holdExpired(b) ? 'The 24 hours passed without payment. Nothing was charged.' : {
  held: `Pay before ${b.holdUntil ? fmtStamp(b.holdUntil) : ''} Dhaka time to keep this price.`, queued: 'The agency is confirming it with the airline. The ticket number appears here as soon as it is issued.',
  ticketed: 'On a live site the traveller shows this at check-in. This one is a sample.', cancelled: 'Nothing was charged.', refunded: `${money(b.refund ?? 0)} goes back to ${b.method}.`,
}[b.status]

export default function Trip({ pnr }: { pnr: string }) {
  const { bookings } = useStore()
  const b = bookings.find((x) => x.pnr === pnr.toUpperCase())
  const [ask, setAsk] = useState(false)
  if (!b) return <div className="wrap plain"><h1>We could not find that booking</h1><p>Demo bookings live only in the browser that made them. Check the reference, or make a new booking.</p><A className="btn btn-go" href={'/my-booking'}>Look up a booking</A></div>
  const q = refundQuote(b), gone = b.legs[0]!.offer.segments[0]!.dep < Date.now()
  return (
    <div className="trip-page">
      <section className="trip-top">
        <div className="wrap trip-cols"><div>
          <h1>{headline(b)}</h1><p>{subline(b)}</p>
          <div className="acts">
            {b.status === 'held' && !holdExpired(b) && <><button className="btn btn-go" onClick={() => issue(b.pnr, 'bKash')}>Pay {money(b.totals.total)} with bKash</button><button className="btn btn-line" onClick={() => cancelHold(b.pnr)}>Cancel hold</button></>}
            {b.status === 'ticketed' && <button className="btn btn-go" onClick={() => print()}>Print or save as PDF</button>}
            {(b.status === 'ticketed' || b.status === 'queued') && !gone && <button className="btn btn-line" aria-expanded={ask} onClick={() => setAsk(!ask)}>Cancel and refund</button>}
            {(b.status === 'cancelled' || b.status === 'refunded' || holdExpired(b)) && <A className="btn btn-go" href={'/'}>Search flights</A>}
          </div>
          {ask && (b.status === 'ticketed' || b.status === 'queued') && (
            <div className="ask" role="group" aria-label="Refund amount">
              {b.status === 'queued' ? <p>The ticket is not issued yet, so you get everything back: <b>{money(b.totals.total)}</b>.</p> : <>
                <dl><div><dt>Fare back after the cancel fee</dt><dd>{money(q.fareBack)}</dd></div><div><dt>Taxes back</dt><dd>{money(q.tax)}</dd></div><div><dt>Not refunded</dt><dd>{money(q.penalty + q.kept)}</dd></div><div className="sum-total"><dt>You get</dt><dd>{money(q.amount)}</dd></div></dl></>}
              <div className="acts"><button className="btn btn-go" onClick={() => { refund(b.pnr); setAsk(false) }}>Refund {money(b.status === 'queued' ? b.totals.total : q.amount)}</button><button className="btn btn-soft" onClick={() => setAsk(false)}>Keep my ticket</button></div>
            </div>
          )}
          </div><Pass b={b} />
        </div>
      </section>

      <article className="wrap eticket" aria-label="Electronic ticket">
        <header><div><p className="e-brand">Kendro</p><StatusTag status={b.status} expired={holdExpired(b)} /></div><dl><div><dt>Booking reference</dt><dd className="pnr">{b.pnr}</dd></div><div><dt>Booked</dt><dd>{fmtStamp(b.createdAt)}</dd></div></dl></header>
        <p className="specimen">Sample ticket from a demo website. Not valid for travel, visa or any official use.</p>
        {b.legs.map((l, li) => l.offer.segments.map((s, si) => {
          const A = airport(s.from), Z = airport(s.to), f = family(l.offer, l.family), plus = daysBetween(localDate(s.dep, A.tz), localDate(s.arr, Z.tz))
          return (
            <section key={`${li}${si}`} className="e-flight">
              <div className="e-air"><Fin code={l.offer.airline} size={44} /><div><b>{airline(l.offer.airline).name}</b><span>{s.flight}</span><span>{s.aircraft}</span></div></div>
              <div className="e-end"><b className="e-time">{clock(s.dep, A.tz)}</b><b>{A.city} ({A.code})</b><span>{A.name}</span><span>{fmtDate(localDate(s.dep, A.tz), 'full')}</span></div>
              <div className="e-mid"><span>{fmtDuration((s.arr - s.dep) / 60000)}</span><i /><span>{l.offer.cabin === 'B' ? 'Business' : 'Economy'}, {f.name}</span></div>
              <div className="e-end"><b className="e-time">{clock(s.arr, Z.tz)}{plus > 0 && <sup>+{plus}</sup>}</b><b>{Z.city} ({Z.code})</b><span>{Z.name}</span><span>{fmtDate(localDate(s.arr, Z.tz), 'full')}</span></div>
            </section>
          )
        }))}
        <div className="scroll-x" tabIndex={0} role="region" aria-label="Travellers">
          <table className="grid">
            <thead><tr><th>Traveller</th><th>Ticket number</th><th>Seats</th><th>Checked bag</th></tr></thead>
            <tbody>{b.travellers.map((t, i) => (
              <tr key={i}><td><b>{t.last.toUpperCase()} / {t.first.toUpperCase()} {t.title.toUpperCase()}</b></td><td>{b.tickets[i] ? `${b.tickets[i]} (sample)` : 'Not issued'}</td>
                <td>{t.type === 'infant' ? 'On lap' : b.legs.flatMap((l, li) => l.offer.segments.map((_, si) => b.seats[`${li}-${si}`]?.[i] || 'At check-in')).join(', ')}</td>
                <td>{t.type === 'infant' ? 'None' : b.legs.map((l, li) => `${family(l.offer, l.family).checkedKg + (b.bags[li]?.[i] ?? 0)} kg`).join(', then ')}</td></tr>
            ))}</tbody>
          </table>
        </div>
        <dl className="e-sum"><div><dt>Fare</dt><dd>{money(b.totals.net)}</dd></div><div><dt>Taxes</dt><dd>{money(b.totals.tax)}</dd></div>{b.totals.seats + b.totals.bags > 0 && <div><dt>Seats and bags</dt><dd>{money(b.totals.seats + b.totals.bags)}</dd></div>}<div><dt>Service fee</dt><dd>{money(b.totals.fee)}</dd></div><div className="sum-total"><dt>{b.status === 'held' ? 'To pay' : 'Total'}</dt><dd>{money(b.totals.total)}</dd></div><div><dt>Payment</dt><dd>{b.method}</dd></div></dl>
      </article>
      <p className="wrap next">The agency sees this booking too. <A href={`/console/bookings/${b.pnr}`}>Open it in the console</A></p>
    </div>
  )
}

export function MyBooking() {
  const { bookings } = useStore()
  const [pnr, setPnr] = useState(''), [name, setName] = useState(''), [err, setErr] = useState('')
  const mine = bookings.filter((b) => !b.sample)
  const find = (e: FormEvent) => {
    e.preventDefault()
    const b = bookings.find((x) => x.pnr === pnr.trim().toUpperCase() && x.travellers.some((t) => t.last.toLowerCase() === name.trim().toLowerCase()))
    if (b) go(`/trip/${b.pnr}`)
    else setErr('No booking matches that reference and surname. Check both and try again.')
  }
  return (
    <div className="wrap plain lookup">
      <div>
        <h1>Find your booking</h1><p>Print the ticket, pay for a hold, or cancel and see the refund first.</p>
        <form onSubmit={find} noValidate>
          <div className="inp"><label htmlFor="pnr">Booking reference</label><input id="pnr" maxLength={6} autoComplete="off" value={pnr} onChange={(e) => { setPnr(e.target.value); setErr('') }} aria-invalid={!!err} aria-describedby="lookup-e" /></div>
          <div className="inp"><label htmlFor="sur">Surname</label><input id="sur" maxLength={40} autoComplete="off" value={name} onChange={(e) => { setName(e.target.value); setErr('') }} aria-invalid={!!err} aria-describedby="lookup-e" /></div>
          <p className="err" id="lookup-e" role="alert">{err}</p>
          <button className="btn btn-go">Find booking</button>
        </form>
      </div>
      <div>
        <h2>Made in this browser</h2>
        {mine.length ? <ul className="mine-list">{mine.map((b) => <li key={b.pnr}><A href={`/trip/${b.pnr}`}><Fin code={b.legs[0]!.offer.airline} /><span><b>{routeText(b)}</b><small>{fmtDate(b.legs[0]!.offer.date)}, {b.pnr}</small></span><StatusTag status={b.status} expired={holdExpired(b)} /></A></li>)}</ul>
          : <p>Nothing yet. <A href={'/'}>Search a flight</A> and use the sample details to book in under a minute.</p>}
      </div>
    </div>
  )
}
