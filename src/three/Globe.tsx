'use client'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { calm } from '../components/ui'
import { airport, AIRPORTS } from '../data/airports'
import { Airliner } from './Airliner'
import { ease, Stage, Studio } from './stage'

const RAD = Math.PI / 180, FOV = 26
/** Latitude and longitude on a unit sphere. Longitude 0 faces +z, 90°E faces +x. */
const place = (code: string) => { const a = airport(code), c = Math.cos(a.lat * RAD); return new THREE.Vector3(c * Math.sin(a.lon * RAD), Math.sin(a.lat * RAD), c * Math.cos(a.lon * RAD)) }

/** Where the sun is overhead at this moment, so the night side on screen is the real one. */
export function sunNow(ms: number) {
  const d = new Date(ms), day = (ms - Date.UTC(d.getUTCFullYear(), 0, 0)) / 86_400_000, B = ((day - 81) / 364) * 2 * Math.PI
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B)
  const lat = 23.44 * Math.sin(B) * RAD, lon = -((d.getUTCHours() - 12) * 60 + d.getUTCMinutes() + eot) * 0.25 * RAD
  return new THREE.Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon))
}

const EARTH_VS = /* glsl */ `varying vec2 vUv; varying vec3 vN; varying vec3 vW; varying vec3 vL;
void main(){ vUv = uv; vL = normalize(mat3(1.) * position); vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
const EARTH_FS = /* glsl */ `uniform sampler2D day, night, height, water; uniform vec3 sun; varying vec2 vUv; varying vec3 vN; varying vec3 vW;
uniform mat3 spin;
void main(){
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  vec3 up = normalize(spin * vec3(0., 1., 0.)), E = normalize(cross(up, N)), No = cross(N, E);
  vec2 px = vec2(1. / 2048., 1. / 1024.);
  float hx = texture2D(height, vUv + vec2(px.x, 0.)).r - texture2D(height, vUv - vec2(px.x, 0.)).r;
  float hy = texture2D(height, vUv + vec2(0., px.y)).r - texture2D(height, vUv - vec2(0., px.y)).r;
  vec3 B = normalize(N - (E * hx + No * hy) * 2.6);
  vec3 L = normalize(spin * sun);
  float nl = dot(N, L), lit = max(dot(B, L), 0.);
  float dayK = smoothstep(-.12, .22, nl);
  vec3 d = texture2D(day, vUv).rgb; d = pow(d, vec3(.88)) * vec3(1.06, 1.08, 1.1);
  vec3 n = texture2D(night, vUv).rgb;
  // The night side keeps a faint blue relief so coastlines stay readable.
  float relief = .55 + .75 * max(dot(B, V), 0.);
  vec3 dark = d * vec3(.17, .27, .36) * relief + smoothstep(.018, .15, n.r) * vec3(2.6, 1.7, .8);
  vec3 col = mix(dark, d * (.2 + 1.15 * lit), dayK);
  float sea = texture2D(water, vUv).r;
  vec3 H = normalize(L + V);
  col += sea * pow(max(dot(N, H), 0.), 240.) * lit * vec3(1., .93, .8) * .2;
  float rim = pow(1. - max(dot(N, V), 0.), 3.2);
  col += rim * mix(vec3(.1, .27, .38), vec3(.36, .67, .86), dayK) * .95;
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`
const AIR_VS = /* glsl */ `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
const AIR_FS = /* glsl */ `varying vec3 vN; varying vec3 vW; uniform vec3 sun; uniform mat3 spin;
void main(){ vec3 V = normalize(cameraPosition - vW); float k = max(-dot(normalize(vN), V), 0.); float s = smoothstep(-.5, .6, dot(normalize(vN), normalize(spin * sun)));
  float a = pow(k, 2.6) * 1.5; gl_FragColor = vec4(mix(vec3(.12, .36, .5), vec3(.42, .76, .95), s), a * mix(.45, .95, s)); }`

function Earth({ spin, sun }: { spin: THREE.Matrix3; sun: THREE.Vector3 }) {
  const maps = useLoader(THREE.TextureLoader, ['/globe/day.webp', '/globe/night.webp', '/globe/height.webp', '/globe/water.webp'])
  const { gl, invalidate } = useThree()
  const mat = useMemo(() => {
    maps.forEach((t, i) => { t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); t.colorSpace = i < 2 ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true })
    return new THREE.ShaderMaterial({ vertexShader: EARTH_VS, fragmentShader: EARTH_FS, uniforms: { day: { value: maps[0] }, night: { value: maps[1] }, height: { value: maps[2] }, water: { value: maps[3] }, sun: { value: sun }, spin: { value: spin } } })
  }, [maps, gl, sun, spin])
  useEffect(() => { invalidate(); return () => mat.dispose() }, [mat, invalidate])
  return <mesh rotation={[0, -Math.PI / 2, 0]} material={mat}><sphereGeometry args={[1, 128, 96]} /></mesh>
}

function curve(stops: string[]) {
  const pts: THREE.Vector3[] = []
  for (let i = 1; i < stops.length; i++) {
    const a = place(stops[i - 1]!), b = place(stops[i]!), w = a.angleTo(b), lift = 0.012 + 0.27 * Math.min(1.5, w)
    for (let k = i > 1 ? 1 : 0; k <= 48; k++) {
      const t = k / 48, s = Math.sin(w) || 1
      pts.push(a.clone().multiplyScalar(Math.sin((1 - t) * w) / s).add(b.clone().multiplyScalar(Math.sin(t * w) / s)).normalize().multiplyScalar(1.004 + lift * Math.sin(Math.PI * t)))
    }
  }
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal')
}

function Route({ stops, on, scale }: { stops: string[]; on: boolean; scale: RefObject<number> }) {
  const key = stops.join()
  const still = useMemo(calm, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const path = useMemo(() => curve(key.split(',')), [key])
  const tube = useMemo(() => new THREE.TubeGeometry(path, 160, 1, on ? 10 : 5), [path, on])
  const born = useRef<number | null>(null), plane = useRef<THREE.Group>(null), mesh = useRef<THREE.Mesh>(null)
  // The tube is built at radius 1 and slimmed in the shader, so its width holds steady while the camera moves.
  const mat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color: on ? '#ff3d97' : '#9fc3d1', transparent: !on, opacity: on ? 1 : 0.45, toneMapped: false })
    const width = { value: 0.004 }
    m.userData.width = width
    m.onBeforeCompile = (s) => { s.uniforms.uW = width; s.vertexShader = `uniform float uW;\n${s.vertexShader}`.replace('#include <begin_vertex>', 'vec3 transformed = position - normal * (1. - uW);') }
    return m
  }, [on])
  useEffect(() => () => { tube.dispose(); mat.dispose() }, [tube, mat])
  useFrame(({ clock }) => {
    born.current ??= clock.elapsedTime
    const age = clock.elapsedTime - born.current, total = tube.index!.count
    mat.userData.width.value = (on ? 0.0042 : 0.002) * scale.current
    const k = still || !on ? 1 : 1 - Math.pow(1 - Math.min(1, age / 1.5), 3)
    tube.setDrawRange(0, Math.floor((total * k) / 60) * 60)
    const p = plane.current
    if (!p) return
    const len = path.getLength(), t = still ? 0.55 : Math.max(0, ((age - 0.5) / (4.5 + len * 5)) % 1)
    const pos = path.getPointAt(t), dir = path.getTangentAt(t), up = pos.clone().normalize()
    const right = up.clone().cross(dir).normalize()
    p.position.copy(pos).addScaledVector(up, 0.012 * scale.current)
    p.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, dir.clone().cross(right), dir))
    p.scale.setScalar(0.031 * scale.current * Math.min(1, Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * 7))
  })
  return (
    <>
      <mesh ref={mesh} geometry={tube} material={mat} frustumCulled={false} />
      {on && <group ref={plane}><Airliner detail={false} livery={{ body: '#ffffff', tail: '#d4006a', accent: '#ffffff' }} /></group>}
    </>
  )
}

export type GlobeRoute = { stops: string[]; on?: boolean }
type Frame = { x: number; y: number; size: number; avoid?: { x: number; y: number } }
type SceneProps = { routes: GlobeRoute[]; frame: Frame; labels: string[]; tags: RefObject<Map<string, HTMLElement>>; drag: RefObject<{ yaw: number; pitch: number; at: number }> }

function Scene({ routes, frame, labels, tags, drag }: SceneProps) {
  const { camera, size, invalidate, gl } = useThree()
  const still = useMemo(calm, [])
  const outer = useRef<THREE.Group>(null), inner = useRef<THREE.Group>(null)
  const spin = useMemo(() => new THREE.Matrix3(), []), sun = useMemo(() => sunNow(Date.now()), []), scale = useRef(1)
  const active = routes.find((r) => r.on) ?? routes[0]
  const goal = useMemo(() => {
    const pts = (active?.stops ?? ['DAC']).map(place)
    const mid = pts.reduce((a, b) => a.add(b), new THREE.Vector3()).add(place('DAC').multiplyScalar(0.35)).normalize()
    const spread = Math.max(0.02, ...pts.map((p) => p.angleTo(mid)))
    // Zoom so the route fills a third of the frame, within limits that keep the Earth recognisable.
    const s = Math.min(frame.size * 1.4, Math.max(frame.size, 0.27 / Math.sin(Math.min(spread, 1.4))))
    const focal = 0.5 / (Math.tan((FOV / 2) * RAD) * s)
    let pitch = Math.asin(mid.y)
    pitch -= 0.3 // look from a little south, so routes arch above the ground
    return { yaw: -Math.atan2(mid.x, mid.z), pitch, dist: Math.sqrt(1 + focal * focal) }
  }, [active, frame.size])
  const now = useRef({ yaw: still ? goal.yaw : goal.yaw - 1.5, pitch: still ? goal.pitch : 0.1, dist: still ? goal.dist : goal.dist * 1.9 })

  useEffect(() => { invalidate() }, [goal, labels, size, invalidate])
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.setViewOffset(size.width, size.height, -(frame.x - 0.5) * size.width, -(frame.y - 0.5) * size.height, size.width, size.height)
    return () => cam.clearViewOffset()
  }, [camera, size, frame.x, frame.y])

  useFrame((st, dt) => {
    const o = outer.current, i = inner.current, n = now.current
    if (!o || !i) return
    const d = drag.current, idle = still ? 0 : Math.sin(st.clock.elapsedTime * 0.16) * 0.05
    let yaw = goal.yaw + d.yaw + idle
    yaw -= Math.round((yaw - n.yaw) / (2 * Math.PI)) * 2 * Math.PI
    const quick = performance.now() - d.at < 260 ? 14 : 2.6
    n.yaw = still ? yaw : ease(n.yaw, yaw, quick, dt); n.pitch = still ? goal.pitch + d.pitch : ease(n.pitch, goal.pitch + d.pitch, quick, dt); n.dist = still ? goal.dist : ease(n.dist, goal.dist, 2.2, dt)
    o.rotation.x = n.pitch; i.rotation.y = n.yaw
    st.camera.position.set(0, 0, n.dist); st.camera.lookAt(0, 0, 0)
    o.updateMatrixWorld(true); st.camera.updateMatrixWorld()
    spin.setFromMatrix4(i.matrixWorld)
    scale.current = Math.max(0.35, (n.dist - 1) / 2.4)

    // City names are real buttons laid over the canvas; place them, hide the far side, avoid collisions.
    const taken: [number, number, number, number][] = [], v = new THREE.Vector3(), w = size.width, h = size.height
    const lit = new Set(active?.stops)
    for (const code of labels) {
      const el = tags.current.get(code)
      if (!el) continue
      v.copy(place(code)).applyMatrix4(i.matrixWorld)
      const facing = v.clone().normalize().dot(st.camera.position.clone().sub(v).normalize())
      v.project(st.camera)
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h, tw = el.offsetWidth || 70, strong = lit.has(code) || code === 'DAC'
      const left = x + tw > w - 6
      const b: [number, number, number, number] = left ? [x - tw, y - 13, x + 8, y + 13] : [x - 8, y - 13, x + tw, y + 13]
      const blocked = (frame.avoid && b[0] < frame.avoid.x && y < frame.avoid.y) || b[0] < 4 || y < 14 || y > h - 14
      const hit = taken.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])
      const show = facing > 0.12 && !blocked && !hit
      if (show) taken.push(b)
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      el.style.visibility = show || (strong && facing > 0.05 && !hit) ? 'visible' : 'hidden'
      if (el.classList.contains('flip') !== left) { el.classList.toggle('flip', left); el.style.setProperty('--w', `${tw}px`) }
    }
    gl.domElement.parentElement?.parentElement?.classList.add('ready')
  })

  return (
    <>
      <Studio intensity={0.9} />
      <directionalLight position={[3, 4, 5]} intensity={2.2} />
      <group ref={outer}><group ref={inner}>
        <Suspense fallback={<mesh><sphereGeometry args={[1, 64, 48]} /><meshBasicMaterial color="#123644" /></mesh>}><Earth spin={spin} sun={sun} /></Suspense>
        <mesh scale={1.16}><sphereGeometry args={[1, 64, 48]} /><shaderMaterial args={[{ vertexShader: AIR_VS, fragmentShader: AIR_FS, uniforms: { sun: { value: sun }, spin: { value: spin } }, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }]} /></mesh>
        {routes.map((r) => <Route key={`${r.stops.join()}${!!r.on}`} stops={r.stops} on={!!r.on} scale={scale} />)}
        <Pins codes={labels} lit={active?.stops ?? []} scale={scale} />
      </group></group>
    </>
  )
}

function Pins({ codes, lit, scale }: { codes: string[]; lit: string[]; scale: RefObject<number> }) {
  const refs = useRef<(THREE.Group | null)[]>([])
  useFrame(({ clock }) => refs.current.forEach((g, i) => { if (!g) return; const on = lit.includes(codes[i]!); g.scale.setScalar(scale.current * (on ? 1.35 + 0.18 * Math.sin(clock.elapsedTime * 3) : 1)) }))
  return <>{codes.map((c, i) => { const p = place(c), on = lit.includes(c); return (
    <group key={c} ref={(g) => { refs.current[i] = g }} position={p.clone().multiplyScalar(1.003)} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), p)}>
      <mesh><circleGeometry args={[0.0085, 24]} /><meshBasicMaterial color={on ? '#ff3d97' : '#ffffff'} toneMapped={false} /></mesh>
      {on && <mesh position={[0, 0, -0.0004]}><circleGeometry args={[0.0125, 24]} /><meshBasicMaterial color="#ffffff" toneMapped={false} /></mesh>}
    </group>) })}</>
}

const ORDER = ['DAC', 'DXB', 'JED', 'KUL', 'LHR', 'SIN', 'BKK', 'IST', 'KTM', 'DEL', 'NRT', 'SYD', 'CAN', 'MLE', 'FCO', 'DOH', 'RUH', 'KWI', 'MCT', 'CCU', 'MED', 'JFK', 'YYZ']
export function Globe({ routes, frame, onPick, label, fallback }: { routes: GlobeRoute[]; frame: Frame; onPick?: (code: string) => void; label: string; fallback: React.ReactNode }) {
  const tags = useRef(new Map<string, HTMLElement>()), drag = useRef({ yaw: 0, pitch: 0, at: 0 }), grab = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null)
  const active = routes.find((r) => r.on) ?? routes[0], key = active?.stops.join() ?? ''
  const [held, setHeld] = useState(false)
  useEffect(() => { drag.current = { yaw: 0, pitch: 0, at: 0 } }, [key])
  const labels = useMemo(() => {
    const all = onPick ? ORDER : [...new Set(routes.flatMap((r) => r.stops))]
    return [...new Set([...key.split(',').filter(Boolean), ...all])]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, JSON.stringify(routes), !!onPick])
  const known = new Set(AIRPORTS.map((a) => a.code))
  return (
    <div className={`globe ${held ? 'held' : ''}`} role={onPick ? 'group' : 'img'} aria-label={label}
      onPointerDown={(e) => { if ((e.target as HTMLElement).closest('button')) return; grab.current = { x: e.clientX, y: e.clientY, ...drag.current }; setHeld(true); e.currentTarget.setPointerCapture(e.pointerId) }}
      onPointerMove={(e) => { const g = grab.current; if (!g) return; const k = 3.2 / e.currentTarget.clientHeight; drag.current = { yaw: g.yaw + (e.clientX - g.x) * k, pitch: Math.max(-1.1, Math.min(1.1, g.pitch + (e.clientY - g.y) * k)), at: performance.now() } }}
      onPointerUp={() => { grab.current = null; setHeld(false) }} onPointerCancel={() => { grab.current = null; setHeld(false) }}>
      <Stage fov={FOV} z={6} fallback={fallback}><Scene routes={routes} frame={frame} labels={labels.filter((c) => known.has(c))} tags={tags} drag={drag} /></Stage>
      <div className="globe-tags">
        {labels.map((c) => {
          const set = (el: HTMLElement | null) => { if (el) tags.current.set(c, el); else tags.current.delete(c) }, on = active?.stops.includes(c) || c === 'DAC'
          return onPick && c !== 'DAC' ? <button key={c} type="button" ref={set} className={on ? 'on' : ''} aria-label={`Fly to ${airport(c).city}`} onClick={() => onPick(c)}><span>{airport(c).city}</span></button> : <i key={c} ref={set} className={on ? 'on' : ''}><span>{airport(c).city}</span></i>
        })}
      </div>
    </div>
  )
}
