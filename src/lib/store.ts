// Everything the visitor does in the demo is kept in their own browser (localStorage).
// Nothing is sent to a server. In production this module becomes calls to the booking API.
import { useSyncExternalStore } from 'react'
import { airport } from '../data/airports'
import { DEFAULT_RULES, family, hash, priceOffer, searchFlights, seats, type FamilyId, type Offer, type Pax, type Rules, type Zone } from './engine'
import { addDays, DAY, today } from './time'

export type Traveller = { type: 'adult' | 'child' | 'infant'; title: string; first: string; last: string; dob: string; passport: string; expiry: string }
export type Leg = { offer: Offer; family: FamilyId }
export type Status = 'held' | 'queued' | 'ticketed' | 'cancelled' | 'refunded'
export type Totals = { net: number; tax: number; fee: number; seats: number; bags: number; total: number }
export type Booking = {
  pnr: string; createdAt: number; status: Status; holdUntil?: number; legs: Leg[]; pax: Pax; travellers: Traveller[]
  contact: { email: string; phone: string }; seats: Record<string, string[]>; bags: number[][]
  method: string; totals: Totals; tickets: string[]; refund?: number; channel: 'Website' | 'Counter'; sample: boolean
}
export type LedgerRow = { id: string; at: number; text: string; pnr?: string; amount: number }
type State = { v: 3; bookings: Booking[]; rules: Rules; ledger: LedgerRow[] }

const KEY = 'kendro-demo-v3'
const OPENING = 1_800_000

/** What the agency owes its suppliers for a booking (everything except its own service fee). */
export const supplierCost = (t: Totals) => t.total - t.fee

const NAMES: [string, string, string][] = [
  ['Mr', 'Tanvir', 'Rahman'], ['Ms', 'Nusrat', 'Jahan'], ['Mr', 'Kamal', 'Hossain'], ['Mrs', 'Farzana', 'Akter'], ['Mr', 'Arif', 'Chowdhury'], ['Ms', 'Sadia', 'Islam'],
  ['Mr', 'Mizanur', 'Khan'], ['Mrs', 'Rokeya', 'Begum'], ['Mr', 'Imran', 'Sarker'], ['Ms', 'Tahmina', 'Haque'], ['Mr', 'Rafiq', 'Miah'], ['Mr', 'Shuvo', 'Das'],
]
const PLAN: [string, string, number, number, Status, FamilyId, number][] = [
  ['DAC', 'CXB', 0.05, 9, 'held', 'saver', 2], ['DAC', 'JED', 0.12, 24, 'ticketed', 'classic', 2], ['DAC', 'KUL', 0.3, 15, 'ticketed', 'saver', 1],
  ['DAC', 'DXB', 0.5, 31, 'held', 'classic', 1], ['CGP', 'DXB', 1.1, 12, 'ticketed', 'saver', 1], ['DAC', 'BKK', 1.4, 20, 'ticketed', 'flex', 2],
  ['DAC', 'CXB', 2.2, 6, 'ticketed', 'saver', 4], ['ZYL', 'LHR', 2.6, 42, 'ticketed', 'classic', 1], ['DAC', 'CCU', 3.1, 8, 'refunded', 'classic', 1],
  ['DAC', 'RUH', 3.4, 19, 'ticketed', 'saver', 1], ['DAC', 'SIN', 4.3, 27, 'ticketed', 'classic', 2], ['DAC', 'KTM', 5.2, 11, 'cancelled', 'saver', 2],
  ['DAC', 'DOH', 5.6, 33, 'ticketed', 'saver', 1], ['DAC', 'ZYL', 6.3, 7, 'ticketed', 'saver', 2], ['DAC', 'JED', 7.1, 38, 'ticketed', 'classic', 1],
  ['DAC', 'KUL', 8.2, 23, 'ticketed', 'saver', 2], ['DAC', 'MLE', 9.4, 29, 'ticketed', 'flex', 2], ['DAC', 'DEL', 10.3, 16, 'ticketed', 'saver', 1],
  ['DAC', 'IST', 11.6, 44, 'ticketed', 'classic', 1], ['DAC', 'CGP', 12.2, 5, 'ticketed', 'saver', 1], ['DAC', 'DXB', 12.8, 26, 'ticketed', 'classic', 1],
]

const PNR_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
function pnrFrom(rand: () => number) { return Array.from({ length: 6 }, () => PNR_ABC[Math.floor(rand() * PNR_ABC.length)]).join('') }
const ticketNo = (seed: string) => `000-${String(Math.floor(hash(seed) * 1e10)).padStart(10, '0')}`

function seed(): State {
  const now = Date.now(), t0 = today()
  const bookings: Booking[] = [], ledger: LedgerRow[] = [{ id: 'open', at: now - 14 * DAY, text: 'Opening deposit', amount: OPENING }]
  PLAN.forEach(([from, to, ago, ahead, status, fam, adults], i) => {
    const offers = searchFlights(from, to, addDays(t0, ahead))
    const offer = offers[Math.min(offers.length - 1, i % 3)]
    if (!offer) return
    let k = 0
    const pnr = pnrFrom(() => hash(`seed${i}-${k++}`))
    const pax = { adults, children: 0, infants: 0 }
    const p = priceOffer(offer, fam, pax, DEFAULT_RULES)
    const totals = { net: p.net, tax: p.tax, fee: p.fee, seats: 0, bags: 0, total: p.total }
    const people = Array.from({ length: adults }, (_, j): Traveller => {
      const n = NAMES[(i + j * 5) % NAMES.length]!
      return { type: 'adult', title: n[0], first: n[1], last: n[2], dob: '1990-01-01', passport: '', expiry: '' }
    })
    const at = now - ago * DAY
    const b: Booking = {
      pnr, createdAt: at, status, legs: [{ offer, family: fam }], pax, travellers: people, contact: { email: 'traveller@example.com', phone: '01700000000' },
      seats: {}, bags: [people.map(() => 0)], method: status === 'held' ? 'Not paid yet' : ['bKash', 'Card', 'Nagad', 'Bank transfer'][i % 4]!, totals,
      tickets: status === 'ticketed' || status === 'refunded' ? people.map((_, j) => ticketNo(pnr + j)) : [], channel: i % 3 === 1 ? 'Counter' : 'Website', sample: true,
    }
    if (status === 'held') b.holdUntil = at + DAY
    if (status === 'ticketed' || status === 'refunded') ledger.push({ id: `t${i}`, at, text: `Ticket issued, ${from} to ${to}`, pnr, amount: -supplierCost(totals) })
    if (status === 'refunded') { b.refund = refundQuote(b).amount; ledger.push({ id: `r${i}`, at: at + DAY / 2, text: `Supplier refund, ${from} to ${to}`, pnr, amount: b.refund }) }
    bookings.push(b)
  })
  ledger.push({ id: 'top', at: now - 6.8 * DAY, text: 'Bank deposit', amount: 600_000 })
  return { v: 3, bookings, rules: structuredClone(DEFAULT_RULES), ledger: ledger.sort((a, b) => b.at - a.at) }
}

function read(): State {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as State | null
    if (s?.v === 3 && Array.isArray(s.bookings) && Array.isArray(s.ledger) && s.rules?.domestic) return s
  } catch { /* blocked or damaged storage: start clean */ }
  return seed()
}
let state = read()
const subs = new Set<() => void>()
function commit(next: State) {
  state = next
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* private mode: keep it in memory */ }
  subs.forEach((f) => f())
}
export const useStore = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => state)
export const getState = () => state
export const resetDemo = () => commit(seed())
export const balanceOf = (s: Pick<State, 'ledger'>) => s.ledger.reduce((n, r) => n + r.amount, 0)

const uid = () => crypto.getRandomValues(new Uint32Array(2)).join('')
const patch = (pnr: string, p: Partial<Booking>) => state.bookings.map((b) => (b.pnr === pnr ? { ...b, ...p } : b))
export const holdExpired = (b: Booking) => b.status === 'held' && !!b.holdUntil && b.holdUntil < Date.now()

export function createBooking(d: Pick<Booking, 'legs' | 'pax' | 'travellers' | 'contact' | 'seats' | 'bags' | 'totals'>, method: string | null): Booking {
  let pnr: string
  do pnr = pnrFrom(() => crypto.getRandomValues(new Uint32Array(1))[0]! / 4294967296)
  while (state.bookings.some((b) => b.pnr === pnr))
  const b: Booking = { ...d, pnr, createdAt: Date.now(), status: 'held', holdUntil: Date.now() + DAY, method: method ?? 'Not paid yet', tickets: [], channel: 'Website', sample: false }
  commit({ ...state, bookings: [b, ...state.bookings] })
  return method ? issue(pnr, method) : b
}
/** Pays the supplier from the agency wallet and writes ticket numbers. Queues if the wallet is short. */
export function issue(pnr: string, method?: string): Booking {
  const b = state.bookings.find((x) => x.pnr === pnr)
  if (!b) throw new Error('Booking not found')
  if ((b.status !== 'held' && b.status !== 'queued') || holdExpired(b)) return b
  const cost = supplierCost(b.totals)
  const paid = { method: method ?? (b.method === 'Not paid yet' ? 'Cash at counter' : b.method), holdUntil: undefined }
  if (balanceOf(state) < cost) commit({ ...state, bookings: patch(pnr, { status: 'queued', ...paid }) })
  else commit({
    ...state,
    bookings: patch(pnr, { status: 'ticketed', ...paid, tickets: b.travellers.map((_, i) => ticketNo(pnr + i)) }),
    ledger: [{ id: uid(), at: Date.now(), text: `Ticket issued, ${b.legs[0]!.offer.from} to ${b.legs[0]!.offer.to}`, pnr, amount: -cost }, ...state.ledger],
  })
  return state.bookings.find((x) => x.pnr === pnr)!
}
export function cancelHold(pnr: string) {
  const b = state.bookings.find((x) => x.pnr === pnr)
  if (b?.status === 'held') commit({ ...state, bookings: patch(pnr, { status: 'cancelled', holdUntil: undefined }) })
}
/** Fare minus the airline's refund fee; taxes come back in full; seats, bags and service fee do not. */
export function refundQuote(b: Pick<Booking, 'legs' | 'totals' | 'pax'>) {
  let fareBack = 0, penalty = 0
  const weights = b.legs.map((l) => l.offer.net * family(l.offer, l.family).factor), sum = weights.reduce((a, c) => a + c, 0)
  b.legs.forEach((l, i) => {
    const share = Math.round((b.totals.net * weights[i]!) / sum), fee = family(l.offer, l.family).refundFee
    const lost = fee === null ? share : Math.min(share, fee * (b.pax.adults + b.pax.children))
    penalty += lost; fareBack += share - lost
  })
  return { fareBack, penalty, tax: b.totals.tax, kept: b.totals.fee + b.totals.seats + b.totals.bags, amount: fareBack + b.totals.tax }
}
export function refund(pnr: string) {
  const b = state.bookings.find((x) => x.pnr === pnr)
  if (!b || (b.status !== 'ticketed' && b.status !== 'queued') || b.legs[0]!.offer.segments[0]!.dep < Date.now()) return
  if (b.status === 'queued') { commit({ ...state, bookings: patch(pnr, { status: 'refunded', refund: b.totals.total }) }); return }
  const amount = refundQuote(b).amount
  commit({
    ...state, bookings: patch(pnr, { status: 'refunded', refund: amount }),
    ledger: [{ id: uid(), at: Date.now(), text: `Supplier refund, ${b.legs[0]!.offer.from} to ${b.legs[0]!.offer.to}`, pnr, amount }, ...state.ledger],
  })
}
export function setRule(zone: Zone, r: { pct: number; flat: number }) {
  const clean = { pct: Math.min(25, Math.max(0, r.pct || 0)), flat: Math.min(20000, Math.max(0, Math.round(r.flat || 0))) }
  commit({ ...state, rules: { ...state.rules, [zone]: clean } })
}
export function topUp(amount: number) {
  if (!(amount > 0) || amount > 5_000_000) return
  commit({ ...state, ledger: [{ id: uid(), at: Date.now(), text: 'Bank deposit (demo)', amount: Math.round(amount) }, ...state.ledger] })
}
export const seatFee = (legs: Leg[], chosen: Record<string, string[]>) => legs.reduce((n, l, li) => n + l.offer.segments.reduce((m, s, si) => {
  const picks = chosen[`${li}-${si}`] ?? []
  if (!picks.some(Boolean)) return m
  const map = new Map(seats(s, l.offer.cabin, l.offer.zone).map((x) => [x.id, x.fee]))
  return m + picks.reduce((k, id) => k + (map.get(id) ?? 0), 0)
}, 0), 0)
export const routeText = (b: Pick<Booking, 'legs'>) => `${airport(b.legs[0]!.offer.from).city} to ${airport(b.legs[0]!.offer.to).city}`
