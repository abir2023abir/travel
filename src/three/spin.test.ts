import { describe, expect, it } from 'vitest'
import { SPIN, startSpin, stepSpin, type Hand, type Spin } from './spin'

const goal = { yaw: -1.2, pitch: 0.2, dist: 3 }, off: Hand = { held: false, yaw: 0, pitch: 0, pause: false }, dt = 1 / 60
const run = (s: Spin, secs: number, hand = off, auto = true, step = dt) => { const all = [s]; for (let t = 0; t < secs; t += step) { s = stepSpin(s, goal, hand, auto, step); all.push(s) } return all }
/** The largest change of speed between two frames: a visible jerk shows up here. */
const jerk = (a: Spin[]) => Math.max(...a.slice(1).map((s, i) => Math.abs(s.vYaw - a[i]!.vYaw)))

describe('globe motion', () => {
  it('flies to the route, then keeps turning by itself', () => {
    const a = run(startSpin(goal), 12), rest = a.find((s) => s.rest > 1)!
    expect(rest.yaw).toBeCloseTo(goal.yaw, 1)
    expect(a.at(-1)!.vYaw).toBeCloseTo(SPIN, 3)
    expect(run(a.at(-1)!, 45).at(-1)!.yaw - a.at(-1)!.yaw).toBeGreaterThan(2 * Math.PI * 0.98)
  })
  it('never jerks on the way', () => expect(jerk(run(startSpin(goal), 20))).toBeLessThan(0.12))
  it('follows the hand exactly', () => {
    const s = run(startSpin(goal), 10).at(-1)!, a = run(s, 0.5, { held: true, yaw: 0.02, pitch: 0, pause: false })
    expect(a.at(-1)!.yaw - s.yaw).toBeCloseTo(0.02 * (a.length - 1), 6)
  })
  it('glides on after a throw, in either direction, and settles into its own turn', () => {
    for (const dir of [1, -1]) {
      const held = run(run(startSpin(goal), 10).at(-1)!, 0.5, { held: true, yaw: 0.03 * dir, pitch: 0, pause: false }).at(-1)!, a = run(held, 8)
      expect(Math.sign(a[5]!.vYaw)).toBe(dir); expect(jerk(a)).toBeLessThan(0.06); expect(a.at(-1)!.vYaw).toBeCloseTo(SPIN, 2)
    }
  })
  it('turns at the same speed on slow and fast screens', () => {
    const s = run(startSpin(goal), 12).at(-1)!
    expect(run(s, 10, off, true, 1 / 30).at(-1)!.yaw).toBeCloseTo(run(s, 10, off, true, 1 / 120).at(-1)!.yaw, 1)
  })
  it('stops while a city name is under the pointer', () => expect(run(run(startSpin(goal), 12).at(-1)!, 2, { ...off, pause: true }).at(-1)!.vYaw).toBeLessThan(0.001))
  it('stays on the route when it is not allowed to turn', () => expect(run(startSpin(goal), 20, off, false).at(-1)!.yaw).toBeCloseTo(goal.yaw, 3))
  it('takes the short way round to a new route after many turns', () => {
    const s = { ...run(startSpin(goal), 12).at(-1)!, yaw: goal.yaw + 6 * Math.PI + 0.4, mode: 'fly' as const, rest: 0 }
    expect(Math.abs(run(s, 6, off, false).at(-1)!.yaw - s.yaw)).toBeLessThan(0.5)
  })
})
