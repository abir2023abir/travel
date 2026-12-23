/** How the globe moves: it flies to a route, rests a moment, then turns by itself. A hand can take over at any time. */
export const SPIN = 0.085 // radians a second, one full turn in about 74 seconds
const MAX = 5
export type Spin = { yaw: number; pitch: number; dist: number; vYaw: number; vPitch: number; vDist: number; mode: 'fly' | 'held' | 'free'; rest: number }
export type Goal = { yaw: number; pitch: number; dist: number }
/** What the hand did since the last frame, in radians. */
export type Hand = { held: boolean; yaw: number; pitch: number; pause: boolean }

export const startSpin = (g: Goal): Spin => ({ yaw: g.yaw - 1.5, pitch: 0.1, dist: g.dist * 1.7, vYaw: 0, vPitch: 0, vDist: 0, mode: 'fly', rest: 0 })
const near = (from: number, to: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from))
/** A critically damped spring: starts and stops without a jerk and never overshoots. */
function damp(x: number, v: number, to: number, time: number, dt: number): [number, number] {
  const w = 2 / time, e = Math.exp(-w * dt), d = x - to, k = (v + w * d) * dt
  return [to + (d + k) * e, (v - w * k) * e]
}
const blend = (a: number, b: number, speed: number, dt: number) => b + (a - b) * Math.exp(-speed * dt)
const tilt = (p: number) => Math.max(-1.1, Math.min(1.1, p))

export function stepSpin(s: Spin, goal: Goal, hand: Hand, auto: boolean, frame: number): Spin {
  const dt = Math.min(Math.max(frame, 0.001), 0.05), n = { ...s }
  ;[n.dist, n.vDist] = damp(s.dist, s.vDist, goal.dist, 0.75, dt)
  if (hand.held) {
    n.mode = 'held'; n.rest = 0
    n.yaw = s.yaw + hand.yaw; n.pitch = tilt(s.pitch + hand.pitch)
    // Remember how fast the hand was moving, so letting go carries on at the same speed.
    n.vYaw = blend(s.vYaw, Math.max(-MAX, Math.min(MAX, hand.yaw / dt)), 18, dt); n.vPitch = blend(s.vPitch, hand.pitch / dt, 18, dt)
    return n
  }
  if (s.mode === 'held') n.mode = 'free'
  if (n.mode === 'fly') {
    const to = near(s.yaw, goal.yaw)
    ;[n.yaw, n.vYaw] = damp(s.yaw, s.vYaw, to, 1, dt); [n.pitch, n.vPitch] = damp(s.pitch, s.vPitch, goal.pitch, 1, dt)
    if (Math.abs(n.yaw - to) < 0.02 && Math.abs(n.vYaw) < 0.03) n.rest += dt
    if (auto && n.rest > 0.7) n.mode = 'free'
    return n
  }
  n.vYaw = blend(s.vYaw, auto && !hand.pause ? SPIN : 0, hand.pause ? 5 : 1.5, dt)
  n.yaw = s.yaw + n.vYaw * dt; n.rest += dt
  if (n.rest < 2 || !auto) { n.vPitch = blend(s.vPitch, 0, 2.4, dt); n.pitch = tilt(s.pitch + n.vPitch * dt) } else [n.pitch, n.vPitch] = damp(s.pitch, s.vPitch, goal.pitch, 3, dt)
  return n
}
