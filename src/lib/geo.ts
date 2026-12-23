import { airport, type Airport } from '../data/airports'
const R = 6371
const rad = Math.PI / 180

export function distanceKm(a: string, b: string) {
  const p = airport(a), q = airport(b)
  const dLat = (q.lat - p.lat) * rad, dLon = (q.lon - p.lon) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(p.lat * rad) * Math.cos(q.lat * rad) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

type LL = Pick<Airport, 'lat' | 'lon'>
const LAT0 = 23.8433 * rad, LON0 = 90.3978 * rad

/** Azimuthal equidistant, centred on Dhaka. Matches scripts/build-map.mjs. 1 unit = 10 km. */
export function project({ lat, lon }: LL): [number, number] {
  const f = lat * rad, l = lon * rad - LON0
  const cosc = Math.sin(LAT0) * Math.sin(f) + Math.cos(LAT0) * Math.cos(f) * Math.cos(l)
  const c = Math.acos(Math.min(1, Math.max(-1, cosc)))
  const k = c < 1e-9 ? 1 : c / Math.sin(c)
  return [637.1 * k * Math.cos(f) * Math.sin(l), -637.1 * k * (Math.cos(LAT0) * Math.sin(f) - Math.sin(LAT0) * Math.cos(f) * Math.cos(l))]
}

/** Points along the great circle between two airports, already projected. */
export function arc(a: string, b: string, n = 40): [number, number][] {
  const p = airport(a), q = airport(b)
  const v = (x: LL) => [Math.cos(x.lat * rad) * Math.cos(x.lon * rad), Math.cos(x.lat * rad) * Math.sin(x.lon * rad), Math.sin(x.lat * rad)] as const
  const A = v(p), B = v(q)
  const w = distanceKm(a, b) / R
  if (w < 1e-6) return [project(p)]
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, s1 = Math.sin((1 - t) * w) / Math.sin(w), s2 = Math.sin(t * w) / Math.sin(w)
    const x = A[0] * s1 + B[0] * s2, y = A[1] * s1 + B[1] * s2, z = A[2] * s1 + B[2] * s2
    return project({ lat: Math.atan2(z, Math.hypot(x, y)) / rad, lon: Math.atan2(y, x) / rad })
  })
}
