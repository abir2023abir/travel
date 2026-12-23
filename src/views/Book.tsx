'use client'
import { useMemo, useRef, useState, type FormEvent } from 'react'
import { airline } from '../data/airlines'
import { airport, isDomestic } from '../data/airports'
import { paxText } from '../components/SearchPanel'
import { Fin } from '../components/ui'
import { bagPerKg, cabinLayout, family, getOffer, priceOffer, seats, type FamilyId } from '../lib/engine'
import { A, go } from '../lib/router'
import { createBooking, seatFee, useStore, type Leg, type Traveller } from '../lib/store'
import { addDays, daysBetween, fmtDate, localDate, money, today } from '../lib/time'
import { readPax, Times } from './Results'

const METHODS = [['bKash', 'Mobile wallet'], ['Nagad', 'Mobile wallet'], ['Card', 'Visa, Mastercard, Amex'], ['Bank transfer', 'BEFTN or NPSB']] as const
const STEPS = ['Travellers', 'Seats and bags', 'Review and pay']
type Errors = Record<string, string>

function checkPeople(list: Traveller[], contact: { email: string; phone: string }, abroad: boolean, first: string, last: string): Errors {
  const e: Errors = {}
  list.forEach((t, i) => {
    const name = /^[A-Za-z][A-Za-z .'-]{0,39}$/
    if (!name.test(t.first.trim())) e[`first${i}`] = 'Use the English letters from the passport or ID'
    if (!name.test(t.last.trim())) e[`last${i}`] = 'Use the English letters from the passport or ID'
    if (!t.dob || t.dob > today() || t.dob < '1910-01-01') e[`dob${i}`] = 'Enter a date of birth'
    else {
      const age = (d: string) => { const y = +d.slice(0, 4) - +t.dob.slice(0, 4); return d.slice(5) < t.dob.slice(5) ? y - 1 : y }
      if (t.type === 'adult' && age(first) < 12) e[`dob${i}`] = 'An adult is 12 or over on the day of travel'
      if (t.type === 'child' && (age(first) < 2 || age(last) > 11)) e[`dob${i}`] = 'A child is 2 to 11 for the whole trip'
      if (t.type === 'infant' && age(last) > 1) e[`dob${i}`] = 'An infant is under 2 for the whole trip'
    }
    if (abroad) {
      if (!/^[A-Za-z0-9]{6,9}$/.test(t.passport)) e[`passport${i}`] = '6 to 9 letters and numbers'
      if (!t.expiry || daysBetween(last, t.expiry) < 183) e[`expiry${i}`] = 'Must be valid six months past the trip'
    }
  })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact.email)) e.email = 'Enter an email like name@example.com'
  if (!/^(?:(?:\+?88)?01[3-9]\d{8}|\+[1-9]\d{7,14})$/.test(contact.phone.replace(/[\s-]/g, ''))) e.phone = 'Enter a number like 01712345678'
  return e
}

export default function Book({ query }: { query: URLSearchParams }) {
  const raw = query.toString()
  const { legs, pax } = useMemo(() => {
    const q = new URLSearchParams(raw)
    const legs = (q.get('o') ?? '').split(',').slice(0, 2).flatMap((x): Leg[] => { const [id, f] = x.split('~'); const offer = id ? getOffer(id) : undefined; return offer && ['saver', 'classic', 'flex'].includes(f ?? '') ? [{ offer, family: f as FamilyId }] : [] })
    return { legs, pax: readPax(q) }
  }, [raw])
  if (!legs.length || legs.length !== (query.get('o') ?? '').split(',').length) return (
    <div className="wrap plain"><h1>This fare is no longer on sale</h1><p>The flight may have left, or the link is incomplete. Search again to see what is available now.</p><A className="btn btn-go" href={'/'}>Search flights</A></div>
  )
  return <Checkout key={raw} legs={legs} pax={pax} />
}

function Checkout({ legs, pax }: { legs: Leg[]; pax: ReturnType<typeof readPax> }) {
  const { rules } = useStore()
  const first = legs[0]!.offer, lastLeg = legs.at(-1)!.offer
  const abroad = !isDomestic(first.from, first.to)
  const [step, setStep] = useState(0), [errors, setErrors] = useState<Errors>({}), [busy, setBusy] = useState(false)
  const [method, setMethod] = useState<string>('bKash'), [agree, setAgree] = useState(false)
  const [contact, setContact] = useState({ email: '', phone: '' })
  const [people, setPeople] = useState<Traveller[]>(() => (['adults', 'children', 'infants'] as const).flatMap((k) => Array.from({ length: pax[k] }, (): Traveller => ({ type: k === 'adults' ? 'adult' : k === 'children' ? 'child' : 'infant', title: 'Mr', first: '', last: '', dob: '', passport: '', expiry: '' }))))
  const seated = pax.adults + pax.children
  const [chosen, setChosen] = useState<Record<string, string[]>>({}), [bags, setBags] = useState<number[][]>(() => legs.map(() => Array(seated).fill(0)))
  const top = useRef<HTMLDivElement>(null)

  const prices = legs.map((l) => priceOffer(l.offer, l.family, pax, rules))
  const add = (k: 'net' | 'tax' | 'fee') => prices.reduce((n, p) => n + p[k], 0)
  const seatSum = useMemo(() => seatFee(legs, chosen), [legs, chosen])
  const bagSum = legs.reduce((n, l, i) => n + bags[i]!.reduce((a, b) => a + b, 0) * bagPerKg(l.offer.zone), 0)
  const totals = { net: add('net'), tax: add('tax'), fee: add('fee'), seats: seatSum, bags: bagSum, total: add('net') + add('tax') + add('fee') + seatSum + bagSum }
  const canHold = daysBetween(today(), first.date) > 3

  const move = (n: number) => { setStep(n); requestAnimationFrame(() => { top.current?.scrollIntoView({ block: 'start' }); top.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true }) }) }
  const edit = (i: number, p: Partial<Traveller>) => setPeople(people.map((t, j) => (j === i ? { ...t, ...p } : t)))
  const lastDate = lastLeg.date
  const submitPeople = (e: FormEvent) => {
    e.preventDefault()
    const bad = checkPeople(people, contact, abroad, first.date, lastDate)
    setErrors(bad)
    const k = Object.keys(bad)[0]
    if (k) document.getElementById(k)?.focus()
    else move(1)
  }
  const sample = () => {
    const names = [['Mr', 'Tanvir', 'Rahman'], ['Ms', 'Nusrat', 'Jahan'], ['Mr', 'Kamal', 'Hossain'], ['Mrs', 'Farzana', 'Akter'], ['Ms', 'Sadia', 'Islam']]
    const year = +first.date.slice(0, 4)
    setPeople(people.map((t, i) => { const n = names[i % 5]!; return { ...t, title: n[0]!, first: n[1]!, last: n[2]!, dob: t.type === 'adult' ? `${year - 34}-01-01` : t.type === 'child' ? `${year - 6}-01-01` : addDays(first.date, -200), passport: abroad ? `DEMO${1001 + i}` : '', expiry: abroad ? addDays(lastDate, 900) : '' } }))
    setContact({ email: 'traveller@example.com', phone: '01700000000' }); setErrors({})
  }
  const finish = async (m: string | null) => {
    if (busy || (!agree)) return
    setBusy(true)
    await new Promise((r) => setTimeout(r, 900)) // stands in for the payment gateway round trip
    const b = createBooking({ legs, pax, travellers: people.map((t) => ({ ...t, first: t.first.trim(), last: t.last.trim(), passport: t.passport.toUpperCase() })), contact, seats: chosen, bags, totals }, m)
    go(`/trip/${b.pnr}`, true)
  }
  const F = (id: string, label: string, input: (p: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => React.ReactNode) => (
    <div className="inp"><label htmlFor={id}>{label}</label>{input({ id, 'aria-invalid': !!errors[id], 'aria-describedby': errors[id] ? `${id}-e` : undefined })}{errors[id] && <p className="err" id={`${id}-e`}>{errors[id]}</p>}</div>
  )

  return (
    <div className="book">
      <header className="path">
        <div className="wrap">
          <h1>{airport(first.from).city} to {airport(first.to).city}{legs.length > 1 ? ' and back' : ''}</h1>
          <ol className="path-line" style={{ '--k': [1 / 6, 0.5, 5 / 6][step] } as React.CSSProperties}>
            <li className="end done"><b>{first.from}</b></li>
            {STEPS.map((x, i) => <li key={x} className={i < step ? 'done' : i === step ? 'now' : ''} aria-current={i === step ? 'step' : undefined}>{i < step ? <button onClick={() => move(i)}>{x}</button> : <span>{x}</span>}</li>)}
            <li className="end"><b>{first.to}</b></li>
          </ol>
        </div>
      </header>
      <div className="wrap book-cols" ref={top}>
        <div className="book-main">
          {step === 0 && (
            <form noValidate onSubmit={submitPeople}>
              <div className="h-row"><h2 tabIndex={-1}>Who is flying?</h2><button type="button" className="btn btn-soft" onClick={sample}>Fill with sample details</button></div>
              <p className="note">This is a demo, so please do not type a real passport number. What you enter stays in this browser.</p>
              {people.map((t, i) => (
                <fieldset key={i} className="person">
                  <legend>{t.type === 'adult' ? 'Adult' : t.type === 'child' ? 'Child' : 'Infant'} {people.slice(0, i + 1).filter((x) => x.type === t.type).length}</legend>
                  <div className="inp i-title"><label htmlFor={`title${i}`}>Title</label><select id={`title${i}`} value={t.title} onChange={(e) => edit(i, { title: e.target.value })}>{(t.type === 'adult' ? ['Mr', 'Mrs', 'Ms'] : ['Mr', 'Ms']).map((x) => <option key={x}>{x}</option>)}</select></div>
                  {F(`first${i}`, 'Given name', (p) => <input {...p} maxLength={40} autoComplete="off" value={t.first} onChange={(e) => edit(i, { first: e.target.value })} />)}
                  {F(`last${i}`, 'Surname', (p) => <input {...p} maxLength={40} autoComplete="off" value={t.last} onChange={(e) => edit(i, { last: e.target.value })} />)}
                  {F(`dob${i}`, 'Date of birth', (p) => <input {...p} type="date" max={today()} value={t.dob} onChange={(e) => edit(i, { dob: e.target.value })} />)}
                  {abroad && F(`passport${i}`, 'Passport number', (p) => <input {...p} maxLength={9} autoComplete="off" value={t.passport} onChange={(e) => edit(i, { passport: e.target.value })} />)}
                  {abroad && F(`expiry${i}`, 'Passport expires', (p) => <input {...p} type="date" min={first.date} value={t.expiry} onChange={(e) => edit(i, { expiry: e.target.value })} />)}
                </fieldset>
              ))}
              <fieldset className="person two"><legend>Contact for this booking</legend>
                {F('email', 'Email', (p) => <input {...p} type="email" maxLength={120} value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} />)}
                {F('phone', 'Mobile number', (p) => <input {...p} type="tel" maxLength={20} value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} />)}
              </fieldset>
              <div className="acts"><button className="btn btn-go">Continue to seats</button></div>
            </form>
          )}
          {step === 1 && (
            <div>
              <h2 tabIndex={-1}>Choose seats</h2>
              <SeatPicker legs={legs} people={people.slice(0, seated)} chosen={chosen} setChosen={setChosen} />
              <h2 className="gap">Extra checked bags</h2>
              {legs.map((l, li) => { const f = family(l.offer, l.family); return (
                <fieldset key={l.offer.id} className="bags"><legend>{airport(l.offer.from).city} to {airport(l.offer.to).city}<small>{f.name} includes {f.checkedKg ? `${f.checkedKg} kg` : 'no checked bag'} each. Extra weight is {money(bagPerKg(l.offer.zone))} a kilo.</small></legend>
                  {people.slice(0, seated).map((t, pi) => (
                    <div key={pi} className="bag-row"><span>{t.first} {t.last}</span><div role="radiogroup" aria-label={`Extra bag for ${t.first} ${t.last}`} className="seg">{[0, 5, 10, 20].map((kg) => <label key={kg}><input type="radio" name={`bag${li}-${pi}`} checked={bags[li]![pi] === kg} onChange={() => setBags(bags.map((r, a) => (a === li ? r.map((v, b) => (b === pi ? kg : v)) : r)))} /><span>{kg ? `+${kg} kg` : 'None'}</span></label>)}</div></div>
                  ))}
                </fieldset>
              ) })}
              <div className="acts"><button className="btn btn-go" onClick={() => move(2)}>Continue to payment</button><button className="btn btn-soft" onClick={() => move(0)}>Back</button></div>
            </div>
          )}
          {step === 2 && (
            <div>
              <h2 tabIndex={-1}>Check the details</h2>
              <ul className="review">{people.map((t, i) => <li key={i}><b>{t.title} {t.first} {t.last}</b><span>Born {fmtDate(t.dob, 'full')}{abroad ? `, passport ${t.passport.toUpperCase()}` : ''}</span><span>{i < seated ? `Seats: ${legs.flatMap((l, li) => l.offer.segments.map((_, si) => chosen[`${li}-${si}`]?.[i] || 'given at check-in')).join(', ')}` : 'On an adult’s lap'}</span></li>)}</ul>
              <h2 className="gap">Pay with</h2>
              <div className="methods" role="radiogroup" aria-label="Payment method">{METHODS.map(([m, d]) => <label key={m}><input type="radio" name="method" checked={method === m} onChange={() => setMethod(m)} /><span><b>{m}</b><small>{d}</small></span></label>)}</div>
              <p className="note">No payment is taken in this demo and no wallet or card details are asked for. On a live site this button opens the payment gateway.</p>
              <label className="agree"><input type="checkbox" checked={agree} onChange={() => setAgree(!agree)} />The names match the {abroad ? 'passports' : 'IDs'} and I have read the change and cancel fees.</label>
              <div className="acts">
                <button className="btn btn-go" disabled={!agree || busy} aria-busy={busy} onClick={() => finish(method)}>{busy ? 'Issuing your ticket' : `Pay ${money(totals.total)}`}</button>
                {canHold && <button className="btn btn-soft" disabled={!agree || busy} onClick={() => finish(null)}>Hold for 24 hours, pay later</button>}
                <button className="btn btn-soft" disabled={busy} onClick={() => move(1)}>Back</button>
              </div>
              {!agree && <p className="note">Tick the box above to continue.</p>}
            </div>
          )}
        </div>
        <aside className="sum" aria-label="Your trip">
          <h2>Your trip</h2>
          {legs.map((l) => { const s = l.offer.segments[0]!; return (
            <div key={l.offer.id} className="sum-leg"><p><Fin code={l.offer.airline} size={24} /><b>{fmtDate(localDate(s.dep, airport(s.from).tz))}</b> {airline(l.offer.airline).name}, {family(l.offer, l.family).name}</p><Times o={l.offer} /></div>
          ) })}
          <dl>
            <div><dt>Fare, {paxText(pax)}</dt><dd>{money(totals.net)}</dd></div>
            <div><dt>Taxes and airport charges</dt><dd>{money(totals.tax)}</dd></div>
            {totals.seats > 0 && <div><dt>Seats</dt><dd>{money(totals.seats)}</dd></div>}
            {totals.bags > 0 && <div><dt>Extra bags</dt><dd>{money(totals.bags)}</dd></div>}
            <div><dt>Service fee</dt><dd>{money(totals.fee)}</dd></div>
            <div className="sum-total"><dt>Total</dt><dd aria-live="polite">{money(totals.total)}</dd></div>
          </dl>
        </aside>
      </div>
    </div>
  )
}

function SeatPicker({ legs, people, chosen, setChosen }: { legs: Leg[]; people: Traveller[]; chosen: Record<string, string[]>; setChosen: (c: Record<string, string[]>) => void }) {
  const flights = legs.flatMap((l, li) => l.offer.segments.map((s, si) => ({ key: `${li}-${si}`, s, l })))
  const [at, setAt] = useState(0), [who, setWho] = useState(0)
  const f = flights[at]!
  const all = useMemo(() => seats(f.s, f.l.offer.cabin, f.l.offer.zone), [f])
  const plan = cabinLayout(f.s, f.l.offer.cabin)
  const picks = chosen[f.key] ?? []
  const choose = (id: string) => {
    const next = people.map((_, i) => picks[i] ?? '')
    if (next[who] === id) next[who] = ''
    else {
      const holder = next.indexOf(id)
      if (holder >= 0) next[holder] = ''
      next[who] = id
      const free = next.findIndex((x) => !x)
      if (free >= 0) setWho(free)
    }
    setChosen({ ...chosen, [f.key]: next })
  }
  const byId = new Map(all.map((x) => [x.id, x]))
  const rows = Array.from({ length: plan.rows }, (_, i) => plan.start + i)
  return (
    <div className="seatbox">
      {flights.length > 1 && <div className="tabs" role="group" aria-label="Flight">{flights.map((x, i) => <button key={x.key} aria-pressed={i === at} onClick={() => { setAt(i); setWho(0) }}>{x.s.from} to {x.s.to}</button>)}</div>}
      <div className="whos" role="group" aria-label="Choosing a seat for">{people.map((t, i) => <button key={i} aria-pressed={i === who} onClick={() => setWho(i)}><b>{t.first} {t.last}</b><small>{picks[i] ? `Seat ${picks[i]}` : 'No seat yet'}</small></button>)}</div>
      <div className="cabin" tabIndex={0} role="region" aria-label={`Seat map, ${f.s.aircraft}. Scroll sideways for more rows.`}>
        <div className="hull">
          <div className="nose" aria-hidden="true" />
          <div className="cabin-rows">
            <div className="col-names" aria-hidden="true">{plan.groups.map((g, i) => <span key={i} className="grp">{g.map((c) => <i key={c}>{c}</i>)}</span>)}</div>
            {rows.map((r) => (
              <div key={r} className={`srow ${plan.exits.includes(r) ? 'exit' : ''}`}>
                {plan.groups.map((g, gi) => <span key={gi} className="grp">{g.map((c) => {
                  const s = byId.get(`${r}${c}`)!, mine = picks.indexOf(s.id)
                  return <button key={c} className={`seat s-${s.kind} ${mine >= 0 ? 'mine' : ''}`} disabled={s.taken} aria-pressed={mine >= 0} aria-label={`Seat ${s.id}${s.taken ? ', taken' : s.fee ? `, ${money(s.fee)}` : ', free'}${mine >= 0 ? `, chosen for ${people[mine]!.first}` : ''}`} title={s.taken ? undefined : `${s.id}, ${s.fee ? money(s.fee) : 'free'}`} onClick={() => choose(s.id)}>{mine >= 0 ? people[mine]!.first[0] : ''}</button>
                })}</span>)}
                <small aria-hidden="true">{r}</small>
              </div>
            ))}
          </div>
        </div>
      </div>
      <ul className="key"><li><i className="seat s-standard" />Free</li><li><i className="seat s-front" />Near the front{f.l.offer.cabin === 'E' && `, ${money(all.find((x) => x.kind === 'front')?.fee ?? 0)}`}</li><li><i className="seat s-legroom" />Extra legroom{f.l.offer.cabin === 'E' && `, ${money(all.find((x) => x.kind === 'legroom')?.fee ?? 0)}`}</li><li><i className="seat off" />Taken</li></ul>
    </div>
  )
}
