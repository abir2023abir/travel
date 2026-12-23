import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_RULES, ONE, priceOffer, searchFlights, type FamilyId } from './engine'
import { balanceOf, cancelHold, createBooking, getState, issue, refund, refundQuote, resetDemo, setRule, supplierCost, topUp } from './store'
import { addDays, today } from './time'

const draft = (fam: FamilyId = 'classic') => {
  const offer = searchFlights('DAC', 'DXB', addDays(today(), 21))[0]!
  const p = priceOffer(offer, fam, ONE, DEFAULT_RULES)
  return { legs: [{ offer, family: fam }], pax: ONE, travellers: [{ type: 'adult' as const, title: 'Mr', first: 'A', last: 'B', dob: '1990-01-01', passport: '', expiry: '' }], contact: { email: 'a@example.com', phone: '017' }, seats: {}, bags: [[0]], totals: { ...p, seats: 0, bags: 0 } }
}
beforeEach(resetDemo)
describe('booking life cycle', () => {
  it('starts with a positive sample wallet', () => expect(balanceOf(getState())).toBeGreaterThan(100_000))
  it('issues a paid booking and debits the supplier cost only', () => {
    const before = balanceOf(getState()), b = createBooking(draft(), 'bKash')
    expect(b.status).toBe('ticketed'); expect(b.tickets).toHaveLength(1)
    expect(balanceOf(getState())).toBe(before - supplierCost(b.totals))
    issue(b.pnr); expect(balanceOf(getState())).toBe(before - supplierCost(b.totals)) // never charged twice
  })
  it('refunds once, by the fare rules', () => {
    const b = createBooking(draft(), 'Card'), q = refundQuote(b), mid = balanceOf(getState())
    refund(b.pnr); refund(b.pnr)
    expect(balanceOf(getState())).toBe(mid + q.amount); expect(q.amount).toBeLessThan(b.totals.total)
    const s = refundQuote(createBooking(draft('saver'), 'Card')); expect(s.fareBack).toBe(0); expect(s.amount).toBe(s.tax)
  })
  it('holds, cancels, and will not issue a cancelled hold', () => {
    const b = createBooking(draft(), null); expect(b.status).toBe('held')
    cancelHold(b.pnr); expect(issue(b.pnr).status).toBe('cancelled')
  })
  it('queues when the wallet is short, then issues after a deposit', () => {
    let n = 0; while (balanceOf(getState()) > 60_000 && n++ < 200) createBooking(draft(), 'Card')
    const b = createBooking(draft(), 'Card'), last = b.status === 'queued' ? b : createBooking(draft(), 'Card')
    expect(last.status).toBe('queued'); expect(balanceOf(getState())).toBeGreaterThanOrEqual(0)
    topUp(500_000); expect(issue(last.pnr).status).toBe('ticketed')
  })
  it('clamps margin rules', () => { setRule('regional', { pct: 999, flat: -5 }); expect(getState().rules.regional).toEqual({ pct: 25, flat: 0 }) })
})
