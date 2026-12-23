import { describe, expect, it } from 'vitest'
import { AIRPORTS } from '../data/airports'
import { DEFAULT_RULES, getOffer, ONE, priceOffer, searchFlights, seats } from './engine'
import { distanceKm, project } from './geo'
import { addDays, clock, daysBetween, localDate, today, zonedToUtc } from './time'

const soon = addDays(today(), 21)
describe('time', () => {
  it('handles fixed offsets, half-hour offsets and daylight saving', () => {
    expect(new Date(zonedToUtc('2027-01-10', 600, 'Asia/Dhaka')).toISOString()).toBe('2027-01-10T04:00:00.000Z')
    expect(new Date(zonedToUtc('2027-01-10', 600, 'Asia/Kathmandu')).toISOString()).toBe('2027-01-10T04:15:00.000Z')
    expect(new Date(zonedToUtc('2027-07-10', 600, 'America/New_York')).toISOString()).toBe('2027-07-10T14:00:00.000Z')
    expect(new Date(zonedToUtc('2027-01-10', 600, 'America/New_York')).toISOString()).toBe('2027-01-10T15:00:00.000Z')
    expect(clock(Date.parse('2027-01-10T04:00:00Z'), 'Asia/Dhaka')).toBe('10:00')
  })
})
describe('geo', () => {
  it('measures Dhaka to Dubai and keeps distances from Dhaka true on the map', () => {
    expect(distanceKm('DAC', 'DXB')).toBeGreaterThan(3450); expect(distanceKm('DAC', 'DXB')).toBeLessThan(3650)
    for (const a of AIRPORTS) expect(Math.hypot(...project(a)) * 10).toBeCloseTo(distanceKm('DAC', a.code), 0)
  })
})
describe('engine', () => {
  it('finds flights from Dhaka to every airport, all well formed', () => {
    for (const a of AIRPORTS) {
      if (a.code === 'DAC') continue
      for (const [f, t] of [['DAC', a.code], [a.code, 'DAC']] as const) {
        const r = searchFlights(f, t, soon)
        expect(r.length, `${f}-${t}`).toBeGreaterThan(0)
        expect(new Set(r.map((o) => o.id)).size).toBe(r.length)
        for (const o of r) {
          expect(localDate(o.segments[0]!.dep, AIRPORTS.find((x) => x.code === f)!.tz)).toBe(soon)
          expect(o.segments[0]!.from).toBe(f); expect(o.segments.at(-1)!.to).toBe(t)
          o.segments.forEach((s, i) => { expect(s.arr).toBeGreaterThan(s.dep); if (i) expect(s.dep).toBeGreaterThan(o.segments[i - 1]!.arr) })
          expect(getOffer(o.id)).toEqual(o)
        }
      }
    }
  })
  it('rejects bad input', () => {
    expect(searchFlights('DAC', 'DAC', soon)).toEqual([]); expect(searchFlights('DAC', 'XXX', soon)).toEqual([])
    expect(searchFlights('DAC', 'DXB', addDays(today(), -1))).toEqual([]); expect(searchFlights('DAC', 'DXB', '2027-02-31')).toEqual([])
    expect(getOffer('junk')).toBeUndefined(); expect(daysBetween('2027-01-01', '2027-01-31')).toBe(30)
  })
  it('adds up: fare + tax + service fee = total, and margin rules change only the fee', () => {
    const o = searchFlights('DAC', 'DXB', soon)[0]!
    const a = priceOffer(o, 'classic', { adults: 2, children: 1, infants: 1 }, DEFAULT_RULES)
    expect(a.total).toBe(a.net + a.tax + a.fee)
    const z = { ...DEFAULT_RULES, regional: { pct: 0, flat: 0 } }
    const b = priceOffer(o, 'saver', ONE, z)
    expect(b.fee).toBe(0); expect(priceOffer(o, 'saver', ONE, DEFAULT_RULES).net).toBe(b.net)
  })
  it('gives every cabin free seats', () => {
    for (const to of ['CXB', 'DXB', 'LHR']) for (const o of searchFlights('DAC', to, soon)) for (const s of o.segments) expect(seats(s, 'E', o.zone).filter((x) => !x.taken).length).toBeGreaterThan(9)
  })
  it('prints sample prices', () => {
    console.log(['CXB', 'CCU', 'KTM', 'KUL', 'DXB', 'JED', 'LHR', 'JFK'].map((t) => { const r = searchFlights('DAC', t, soon); return `${t}: ${r.length} flights from ${priceOffer(r[0]!, 'saver', ONE, DEFAULT_RULES).total}` }).join('\n'))
  })
})
