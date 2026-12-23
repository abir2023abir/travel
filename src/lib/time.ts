export const DAY = 86_400_000
const parts = new Map<string, Intl.DateTimeFormat>()
function offsetMin(ms: number, tz: string) {
  let f = parts.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
    parts.set(tz, f)
  }
  const o: Record<string, number> = {}
  for (const p of f.formatToParts(ms)) if (p.type !== 'literal') o[p.type] = Number(p.value)
  const asUtc = Date.UTC(o.year!, o.month! - 1, o.day!, o.hour!, o.minute!)
  return Math.round((asUtc - Math.floor(ms / 60000) * 60000) / 60000)
}
/** Local wall-clock (date + minutes after midnight) in a zone → UTC milliseconds. */
export function zonedToUtc(date: string, minutes: number, tz: string) {
  const guess = Date.parse(`${date}T00:00:00Z`) + minutes * 60000
  const once = guess - offsetMin(guess, tz) * 60000
  return guess - offsetMin(once, tz) * 60000
}
export function localDate(ms: number, tz: string) {
  return new Date(ms + offsetMin(ms, tz) * 60000).toISOString().slice(0, 10)
}
export const today = () => localDate(Date.now(), 'Asia/Dhaka')
export const isDate = (s: string | null | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s
export const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * DAY).toISOString().slice(0, 10)
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / DAY)
export const LAST_DAY = 330

export const clock = (ms: number, tz: string) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(ms)
const df = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o })
const F = { short: df({ day: 'numeric', month: 'short' }), week: df({ weekday: 'short', day: 'numeric', month: 'short' }), long: df({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }), full: df({ day: 'numeric', month: 'short', year: 'numeric' }), month: df({ month: 'long', year: 'numeric' }), dow: df({ weekday: 'short' }) }
export const fmtDate = (d: string, k: keyof typeof F = 'week') => F[k].format(Date.parse(d))
export const fmtStamp = (ms: number) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dhaka', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(ms)
export const fmtDuration = (m: number) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
export const money = (n: number) => `${n < 0 ? '−' : ''}৳${Math.abs(Math.round(n)).toLocaleString('en-IN')}`
export const moneyShort = (n: number) => n >= 100000 ? `${(n / 100000).toFixed(n >= 1000000 ? 1 : 2)}L` : `${(n / 1000).toFixed(n < 10000 ? 1 : 0)}k`
