// Pre-computes the world outline, projected so that Dhaka is the centre and every
// straight line from it is a true great-circle route (azimuthal equidistant). 1 unit = 10 km.
import { readFileSync, writeFileSync } from 'node:fs'
import { geoAzimuthalEquidistant, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
const load = (f) => JSON.parse(readFileSync(new URL(`../node_modules/world-atlas/${f}`, import.meta.url)))
const DHAKA = [90.3978, 23.8433]
const proj = geoAzimuthalEquidistant().rotate([-DHAKA[0], -DHAKA[1]]).scale(637.1).translate([0, 0]).clipAngle(128).precision(0.4)
const path = geoPath(proj).digits(0)
const land = load('land-50m.json')
const geo = feature(land, land.objects.land)
const polys = geo.features.flatMap((f) => f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [f.geometry.coordinates])
const big = polys.filter((c) => path.area({ type: 'Polygon', coordinates: c }) > 14)
// Keep full detail around Bangladesh, thin out far coastlines where nobody zooms in.
const raw = geoPath(proj).digits(2)({ type: 'MultiPolygon', coordinates: big })
let d = ''
for (const ring of raw.split('M').slice(1)) {
  const pts = ring.replace('Z', '').split('L').map((p) => p.split(',').map(Number))
  const keep = [pts[0]]
  for (const p of pts.slice(1)) {
    const near = Math.hypot(...p) < 95
    if (Math.hypot(p[0] - keep.at(-1)[0], p[1] - keep.at(-1)[1]) >= (near ? 0.12 : 2.1)) keep.push(p)
  }
  if (keep.length > 3) d += 'M' + keep.map((p) => p.map((n) => (Math.hypot(...p) < 95 ? +n.toFixed(1) : Math.round(n))).join(',')).join('L') + 'Z'
}
const c = load('countries-50m.json')
const bd = feature(c, c.objects.countries).features.find((f) => f.properties.name === 'Bangladesh')
const fine = geoPath(proj).digits(1)
writeFileSync(new URL('../src/data/world.json', import.meta.url), JSON.stringify({ land: d, bangladesh: fine(bd) }))
console.log('land', d.length, 'polygons', big.length)
