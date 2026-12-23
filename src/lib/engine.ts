// The demo fare engine. It is deterministic: the same route and date always return the
// same flights, so a price does not change between search, booking and ticket.
// In production `searchFlights` and `getOffer` are the only two functions a GDS / NDC
// supplier adapter has to implement.
import { AIRLINES, airline, type Airline } from '../data/airlines'
import { airport, isAirport, isDomestic } from '../data/airports'
import { distanceKm } from './geo'
import { addDays, daysBetween, isDate, LAST_DAY, localDate, today, zonedToUtc } from './time'

export type Cabin = 'E' | 'B'
export type FamilyId = 'saver' | 'classic' | 'flex'
export type Zone = 'domestic' | 'regional' | 'longhaul'
export type Segment = { flight: string; from: string; to: string; dep: number; arr: number; aircraft: string; wide: boolean }
export type Offer = { id: string; airline: string; from: string; to: string; date: string; cabin: Cabin; segments: Segment[]; minutes: number; layover: number; net: number; tax: number; seatsLeft: number; zone: Zone }
export type Rule = { pct: number; flat: number }
export type Rules = Record<Zone, Rule>
export type Pax = { adults: number; children: number; infants: number }
export type Family = { id: FamilyId; name: string; factor: number; checkedKg: number; cabinKg: number; changeFee: number; refundFee: number | null }

export const DEFAULT_RULES: Rules = { domestic: { pct: 2, flat: 150 }, regional: { pct: 3, flat: 400 }, longhaul: { pct: 3.5, flat: 800 } }

export function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13
  return (h >>> 0) / 4294967296
}

export function zoneOf(from: string, to: string): Zone {
  if (isDomestic(from, to)) return 'domestic'
  return distanceKm(from, to) < 4200 ? 'regional' : 'longhaul'
}

const flyMinutes = (km: number) => Math.round((28 + (km / (km < 700 ? 560 : 850)) * 60) / 5) * 5
const sixty = (n: number) => Math.round(n / 10) * 10

function dayFactor(from: string, to: string, date: string, lead: number) {
  const dow = new Date(date).getUTCDay()
  const week = [1.0, 0.96, 0.92, 0.93, 1.08, 1.07, 1.03][dow]!
  const doy = daysBetween(`${date.slice(0, 4)}-01-01`, date)
  const season = 1 + 0.07 * Math.cos(((doy - 355) / 365) * 2 * Math.PI) + 0.04 * Math.cos(((doy - 170) / 182) * 2 * Math.PI)
  const early = lead < 3 ? 1.34 : lead < 7 ? 1.2 : lead < 14 ? 1.09 : lead < 30 ? 1 : 0.94
  return week * season * early * (0.93 + 0.14 * hash(`${from}${to}${date}`))
}

function flightNo(a: Airline, from: string, to: string, i: number, legacy = 0) {
  return `${a.code} ${100 + Math.floor(hash(a.code + from + to + legacy) * 780) + i * 2}`
}
function seg(a: Airline, from: string, to: string, dep: number, i: number): Segment {
  const km = distanceKm(from, to)
  const wide = km > 3000 && !a.lowCost
  const aircraft = km < 520 ? 'ATR 72-600' : wide ? (hash(a.code + to) > 0.5 ? 'Boeing 787-9' : 'Airbus A330-300') : hash(a.code + from) > 0.5 ? 'Airbus A321neo' : 'Boeing 737-800'
  return { flight: flightNo(a, from, to, i), from, to, dep, arr: dep + flyMinutes(km) * 60000, aircraft, wide }
}

function build(a: Airline, from: string, to: string, date: string, cabin: Cabin, lead: number): Offer[] {
  const stops = new Set([a.hub, ...a.network])
  if (!stops.has(from) || !stops.has(to)) return []
  const direct = from === a.hub || to === a.hub
  const km = distanceKm(from, to)
  const zone = zoneOf(from, to)
  if (cabin === 'B' && (a.lowCost || zone === 'domestic')) return []
  let path = km
  if (!direct) {
    path = distanceKm(from, a.hub) + distanceKm(a.hub, to)
    if (path / km > 1.75 && !(zone === 'domestic')) return []
  }
  const count = zone === 'domestic' ? (direct ? 3 : 1) : km < 1500 && direct ? 2 : direct ? (hash(a.code + from + to) > 0.55 ? 2 : 1) : 2
  const out: Offer[] = []
  for (let i = 0; i < count; i++) {
    const key = `${a.code}${from}${to}${i}`
    // Some services do not run every day of the week.
    if (zone !== 'domestic' && i > 0 && hash(key + new Date(date).getUTCDay()) < 0.28) continue
    const slot = zone === 'domestic' ? 440 + i * 240 + hash(key) * 190 : 60 + ((hash(key) * 1320 + i * 610) % 1330)
    const dep = zonedToUtc(date, Math.round(slot / 5) * 5, airport(from).tz)
    if (dep < Date.now() + 3 * 3600_000) continue
    const segments = direct ? [seg(a, from, to, dep, i)] : [seg(a, from, a.hub, dep, i)]
    let layover = 0
    if (!direct) {
      layover = Math.round((75 + hash(key + 'lay') * 260) / 5) * 5
      segments.push(seg(a, a.hub, to, segments[0]!.arr + layover * 60000, i))
    }
    const base = zone === 'domestic' ? 2300 + path * 4.4 : 6200 + 9 * Math.pow(km, 0.97)
    const hour = (slot / 60) % 24
    const timeF = hour < 5 ? 0.95 : hour > 16 && hour < 21 ? 1.05 : 1
    const net = sixty(base * a.price * (direct ? 1 : 0.91 + 0.05 * i) * timeF * dayFactor(from, to, date, lead) * (cabin === 'B' ? 2.75 : 1))
    const tax = sixty(zone === 'domestic' ? 975 : 2850 + km * 0.62 + (direct ? 0 : 1650))
    const last = segments[segments.length - 1]!
    out.push({ id: [a.code, from, to, date, cabin, i].join('.'), airline: a.code, from, to, date, cabin, segments, layover, minutes: Math.round((last.arr - dep) / 60000), net, tax, seatsLeft: 1 + Math.floor(hash(key + date) * 9), zone })
  }
  return out
}

const cache = new Map<string, Offer[]>()
export function searchFlights(from: string, to: string, date: string, cabin: Cabin = 'E'): Offer[] {
  const now = today()
  if (!isAirport(from) || !isAirport(to) || from === to || !isDate(date)) return []
  const lead = daysBetween(now, date)
  if (lead < 0 || lead > LAST_DAY) return []
  const key = [from, to, date, cabin, now, Math.floor(Date.now() / 600_000)].join()
  const hit = cache.get(key)
  if (hit) return hit
  const res = AIRLINES.flatMap((a) => build(a, from, to, date, cabin, lead)).sort((x, y) => x.net + x.tax - y.net - y.tax)
  if (cache.size > 1500) cache.clear()
  cache.set(key, res)
  return res
}
export function getOffer(id: string): Offer | undefined {
  const [, from, to, date, cabin] = id.split('.')
  if (!from || !to || !date || (cabin !== 'E' && cabin !== 'B')) return undefined
  return searchFlights(from, to, date, cabin).find((o) => o.id === id)
}

export function families(o: Pick<Offer, 'airline' | 'zone' | 'cabin'>): Family[] {
  const lc = airline(o.airline).lowCost, dom = o.zone === 'domestic', far = o.zone === 'longhaul', biz = o.cabin === 'B' ? 10 : 0
  const fee = dom ? 1 : far ? 4 : 2.5
  return [
    { id: 'saver', name: 'Saver', factor: 1, checkedKg: (lc ? 0 : dom ? 20 : 20) + biz, cabinKg: 7, changeFee: 1500 * fee, refundFee: null },
    { id: 'classic', name: 'Classic', factor: 1.09, checkedKg: (dom ? 20 : 30) + biz, cabinKg: 7, changeFee: 800 * fee, refundFee: 1800 * fee },
    { id: 'flex', name: 'Flex', factor: 1.22, checkedKg: (dom ? 30 : 40) + biz, cabinKg: 10, changeFee: 0, refundFee: 600 * fee },
  ]
}
export const family = (o: Offer, id: FamilyId) => families(o).find((f) => f.id === id)!

export type Price = { net: number; tax: number; fee: number; total: number }
/** Price of one flight for a whole party, with the agency's own margin on top. */
export function priceOffer(o: Offer, fam: FamilyId, pax: Pax, rules: Rules): Price {
  const net1 = sixty(o.net * family(o, fam).factor)
  const r = rules[o.zone]
  const net = net1 * pax.adults + sixty(net1 * 0.75) * pax.children + sixty(net1 * 0.1) * pax.infants
  const tax = o.tax * (pax.adults + pax.children) + sixty(o.tax * 0.2) * pax.infants
  const fee = Math.max(0, sixty((net * r.pct) / 100 + r.flat * (pax.adults + pax.children)))
  return { net, tax, fee, total: net + tax + fee }
}
export const ONE: Pax = { adults: 1, children: 0, infants: 0 }
export const fromPrice = (from: string, to: string, date: string, rules: Rules, cabin: Cabin = 'E') => {
  const o = searchFlights(from, to, date, cabin)
  let best: number | null = null
  for (const x of o) { const t = priceOffer(x, 'saver', ONE, rules).total; if (best === null || t < best) best = t }
  return best
}
export type DayFare = { date: string; price: number | null }
export const dayFares = (from: string, to: string, start: string, n: number, rules: Rules, cabin: Cabin = 'E'): DayFare[] =>
  Array.from({ length: n }, (_, i) => { const date = addDays(start, i); return { date, price: fromPrice(from, to, date, rules, cabin) } })

export const bagPerKg = (z: Zone) => (z === 'domestic' ? 120 : z === 'regional' ? 450 : 900)

// Seats ------------------------------------------------------------------
export type Seat = { id: string; row: number; col: string; taken: boolean; fee: number; kind: 'front' | 'legroom' | 'standard' }
export function cabinLayout(s: Segment, cabin: Cabin) {
  if (cabin === 'B') return { groups: s.wide ? [['A'], ['D', 'G'], ['K']] : [['A', 'C'], ['D', 'F']], rows: s.wide ? 7 : 3, start: 1, exits: [] as number[] }
  if (s.aircraft.startsWith('ATR')) return { groups: [['A', 'C'], ['D', 'F']], rows: 18, start: 1, exits: [1] }
  if (s.wide) return { groups: [['A', 'B', 'C'], ['D', 'E', 'F'], ['G', 'H', 'K']], rows: 30, start: 11, exits: [11, 27] }
  return { groups: [['A', 'B', 'C'], ['D', 'E', 'F']], rows: 27, start: 4, exits: [14, 15] }
}
export function seats(s: Segment, cabin: Cabin, zone: Zone): Seat[] {
  const L = cabinLayout(s, cabin), m = zone === 'domestic' ? 0.5 : zone === 'regional' ? 1 : 2
  const day = localDate(s.dep, airport(s.from).tz)
  const load = 0.24 + hash(s.flight + day) * 0.3
  const out: Seat[] = []
  for (let r = L.start; r < L.start + L.rows; r++) for (const g of L.groups) for (const col of g) {
    const kind = cabin === 'B' ? 'standard' : L.exits.includes(r) ? 'legroom' : r < L.start + 4 ? 'front' : 'standard'
    out.push({ id: `${r}${col}`, row: r, col, kind, taken: hash(`${s.flight}${day}${r}${col}`) < load, fee: kind === 'legroom' ? 1600 * m : kind === 'front' ? 800 * m : 0 })
  }
  return out
}
