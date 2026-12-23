'use client'
import { useFrame, useLoader, useThree } from '@react-three/fiber'
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { calm } from '../components/ui'
import { airport, AIRPORTS } from '../data/airports'
import { Airliner } from './Airliner'
import { startSpin, stepSpin, type Spin } from './spin'
import { Stage, Studio } from './stage'

const RAD = Math.PI / 180, FOV = 26
/** Latitude and longitude on a unit sphere. Longitude 0 faces +z, 90°E faces +x. */
const point = (lat: number, lon: number) => { const c = Math.cos(lat * RAD); return new THREE.Vector3(c * Math.sin(lon * RAD), Math.sin(lat * RAD), c * Math.cos(lon * RAD)) }
const place = (code: string) => { const a = airport(code); return point(a.lat, a.lon) }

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
  col += sea * pow(max(dot(N, H), 0.), 26.) * lit * vec3(.35, .62, .8) * .16;
  float rim = pow(1. - max(dot(N, V), 0.), 3.2);
  col += rim * mix(vec3(.1, .27, .38), vec3(.36, .67, .86), dayK) * .95;
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`
const AIR_VS = /* glsl */ `varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`
const AIR_FS = /* glsl */ `varying vec3 vN; varying vec3 vW; uniform vec3 sun; uniform mat3 spin;
void main(){ vec3 V = normalize(cameraPosition - vW); float k = max(-dot(normalize(vN), V), 0.); float s = smoothstep(-.5, .6, dot(normalize(vN), normalize(spin * sun)));
  float a = pow(k, 2.6) * 1.5; gl_FragColor = vec4(mix(vec3(.12, .36, .5), vec3(.42, .76, .95), s), a * mix(.45, .95, s)); }`

function Earth({ spin, sun, onReady }: { spin: THREE.Matrix3; sun: THREE.Vector3; onReady: () => void }) {
  const maps = useLoader(THREE.TextureLoader, ['/globe/day.webp', '/globe/night.webp', '/globe/height.webp', '/globe/water.webp'])
  const { gl, invalidate } = useThree()
  const mat = useMemo(() => {
    maps.forEach((t, i) => { t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy()); t.colorSpace = i < 2 ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true })
    return new THREE.ShaderMaterial({ vertexShader: EARTH_VS, fragmentShader: EARTH_FS, uniforms: { day: { value: maps[0] }, night: { value: maps[1] }, height: { value: maps[2] }, water: { value: maps[3] }, sun: { value: sun }, spin: { value: spin } } })
  }, [maps, gl, sun, spin])
  useEffect(() => {
    // Send the pictures to the graphics card before the first visible frame, so the globe never stutters in.
    maps.forEach((t) => gl.initTexture(t)); onReady(); invalidate()
    return () => mat.dispose()
  }, [mat, maps, gl, onReady, invalidate])
  return <mesh rotation={[0, -Math.PI / 2, 0]} material={mat}><sphereGeometry args={[1, 128, 96]} /></mesh>
}

function curve(stops: THREE.Vector3[], rise = 0.27) {
  const pts: THREE.Vector3[] = []
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1]!, b = stops[i]!, w = a.angleTo(b), lift = 0.012 + rise * Math.min(1.5, w)
    for (let k = i > 1 ? 1 : 0; k <= 48; k++) {
      const t = k / 48, s = Math.sin(w) || 1
      pts.push(a.clone().multiplyScalar(Math.sin((1 - t) * w) / s).add(b.clone().multiplyScalar(Math.sin(t * w) / s)).normalize().multiplyScalar(1.004 + lift * Math.sin(Math.PI * t)))
    }
  }
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal')
}

/** Two soft white trails behind the engines, fading out toward the back. */
function Trails({ mat }: { mat: THREE.ShaderMaterial }) {
  return <>{[0.74, -0.74].map((x) => <mesh key={x} material={mat} position={[x, -0.2, -3.1]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.34, 6.2]} /></mesh>)}</>
}
const trailMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  // uv.y is 0 at the engine and 1 at the far end.
  fragmentShader: 'uniform float t; varying vec2 vUv; void main(){ float y = vUv.y, w = mix(.35, 1., y), x = abs(vUv.x - .5) * 2.; float puff = .78 + .22 * sin(y * 34. - t * 16.); gl_FragColor = vec4(1., 1., 1., (1. - smoothstep(w * .3, w, x)) * pow(1. - y, 1.4) * puff * .85); }',
})
type Clock = RefObject<{ t: number }>

function Route({ stops, on, scale, clock }: { stops: string[]; on: boolean; scale: RefObject<number>; clock: Clock }) {
  const key = stops.join()
  const gentle = useMemo(calm, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const path = useMemo(() => curve(key.split(',').map(place)), [key])
  const tube = useMemo(() => new THREE.TubeGeometry(path, 160, 1, on ? 10 : 5), [path, on])
  const born = useRef<number | null>(null), plane = useRef<THREE.Group>(null), body = useRef<THREE.Group>(null), red = useRef<THREE.Mesh>(null), green = useRef<THREE.Mesh>(null)
  const trail = useMemo(trailMat, []), basis = useMemo(() => new THREE.Matrix4(), [])
  // The tube is built at radius 1 and slimmed in the shader, so its width holds steady while the camera moves.
  // Behind the aircraft the line is solid and glows; ahead of it, dashes run toward the destination.
  const mat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color: on ? '#ff3d97' : '#9fc3d1', transparent: !on, opacity: on ? 1 : 0.45, toneMapped: false })
    const u = { uW: { value: 0.004 }, uT: { value: on ? 0 : 1 }, uFlow: { value: 0 }, uDash: { value: 24 } }
    m.userData.u = u
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u)
      s.vertexShader = `uniform float uW; varying float vAlong;\n${s.vertexShader}`.replace('#include <begin_vertex>', 'vAlong = uv.x; vec3 transformed = position - normal * (1. - uW);')
      if (on) s.fragmentShader = `uniform float uT, uFlow, uDash; varying float vAlong;\n${s.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
        float ahead = vAlong - uT;
        if (ahead > 0. && fract(vAlong * uDash - uFlow) > .5) discard;
        diffuseColor.rgb = ahead > 0. ? mix(diffuseColor.rgb, vec3(1.), .35) : mix(diffuseColor.rgb, vec3(1., .86, .94), smoothstep(-.3, 0., ahead));`)
    }
    return m
  }, [on])
  useEffect(() => () => { tube.dispose(); mat.dispose() }, [tube, mat])
  useEffect(() => () => trail.dispose(), [trail])
  const len = useMemo(() => path.getLength(), [path])
  useFrame(() => {
    const now = clock.current.t
    born.current ??= now
    const age = now - born.current, total = tube.index!.count, u = mat.userData.u
    u.uW.value = (on ? 0.0042 : 0.002) * scale.current
    const k = gentle || !on ? 1 : 1 - Math.pow(1 - Math.min(1, age / 1.5), 3)
    tube.setDrawRange(0, Math.floor((total * k) / 60) * 60)
    const p = plane.current, b = body.current
    if (!p || !b) return
    const t = Math.max(0, ((age - 0.4) / (4 + len * 4)) % 1)
    u.uT.value = t; u.uFlow.value = now * 1.1; u.uDash.value = Math.max(10, Math.round(len * 34)); trail.uniforms.t!.value = now
    const pos = path.getPointAt(t), dir = path.getTangentAt(t), up = pos.clone().normalize()
    const right = up.clone().cross(dir).normalize()
    // A light bob and roll, so the aircraft reads as flying and not as sliding along a wire.
    p.position.copy(pos).addScaledVector(up, (0.014 + 0.0035 * Math.sin(now * 2.1)) * scale.current)
    p.quaternion.setFromRotationMatrix(basis.makeBasis(right, dir.clone().cross(right), dir))
    p.scale.setScalar(0.036 * scale.current * Math.min(1, Math.sin(Math.PI * Math.min(1, t)) * 7))
    b.rotation.set(0.05 * Math.sin(now * 2.1 + 1.2), 0, 0.2 * Math.sin(now * 1.35))
    // Wing lights: a short double flash, about once a second.
    const f = now % 1.1, lit = f < 0.09 || (f > 0.2 && f < 0.29) ? 1 : 0.35
    red.current?.scale.setScalar(lit); green.current?.scale.setScalar(lit)
  })
  return (
    <>
      <mesh geometry={tube} material={mat} frustumCulled={false} />
      {on && (
        <group ref={plane}>
          <group ref={body}>
            <Airliner detail={false} livery={{ body: '#ffffff', tail: '#d4006a', accent: '#ffffff' }} />
            <mesh ref={red} position={[2.1, 0.12, -0.7]}><sphereGeometry args={[0.13, 10, 8]} /><meshBasicMaterial color="#ff4b3e" toneMapped={false} /></mesh>
            <mesh ref={green} position={[-2.1, 0.12, -0.7]}><sphereGeometry args={[0.13, 10, 8]} /><meshBasicMaterial color="#4dffa0" toneMapped={false} /></mesh>
          </group>
          <Trails mat={trail} />
        </group>
      )}
    </>
  )
}

/** Quiet traffic over the rest of the world, so an aircraft is in sight whichever way the globe is turned. Scenery only: not for sale and not labelled. */
const TRAFFIC: [number, number, number, number][] = [
  [40.6, -73.8, 51.5, -0.5], [33.9, -118.4, 35.6, 139.8], [-23.4, -46.5, 38.8, -9.1], [-33.9, 151.2, 21.3, -157.9], [21.3, -157.9, 33.9, -118.4], [-26.1, 28.2, -23.4, -46.5],
  [42, -87.9, -12, -77.1], [49.2, -123.2, 40.6, -73.8], [-1.3, 36.9, 49, 2.5], [1.4, 104, -33.9, 151.2], [-37, 174.8, -33.4, -70.8], [55.6, 37.6, 40, 116.6], [-26.1, 28.2, 25.3, 55.4], [19.4, -99.1, 40.5, -3.6],
]
function Traffic({ scale, clock }: { scale: RefObject<number>; clock: Clock }) {
  const inst = useRef<THREE.InstancedMesh>(null)
  const { paths, lines, jet, look } = useMemo(() => {
    const paths = TRAFFIC.map(([a, b, c, d]) => { const path = curve([point(a, b), point(c, d)], 0.09); return { path, len: path.getLength() } })
    // Every line in one mesh and every aircraft in another: two draw calls for the whole sky.
    const lines = new THREE.BufferGeometry().setFromPoints(paths.flatMap(({ path }) => { const q = path.getSpacedPoints(64); return q.slice(1).flatMap((v, i) => [q[i]!, v]) }))
    const half: [number, number][] = [[0, 1.9], [0.2, 1.45], [0.22, 0.55], [2.1, -0.75], [2.1, -1], [0.22, -0.4], [0.18, -1.4], [0.85, -1.85], [0.85, -2.05], [0, -1.9]]
    const shape = new THREE.Shape([...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])].map(([x, y]) => new THREE.Vector2(x, y)))
    // Drawn flat with the nose along +y, then laid down so the nose points to +z and the top to +y.
    const jet = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2)
    return { paths, lines, jet, look: { m: new THREE.Matrix4(), s: new THREE.Vector3() } }
  }, [])
  useEffect(() => () => { lines.dispose(); jet.dispose() }, [lines, jet])
  useFrame(() => {
    const o = inst.current
    if (!o) return
    paths.forEach(({ path, len }, i) => {
      const t = (clock.current.t / (7 + len * 9) + i * 0.37) % 1, pos = path.getPointAt(t), dir = path.getTangentAt(t), up = pos.clone().normalize(), right = up.clone().cross(dir).normalize()
      look.m.makeBasis(right, dir.clone().cross(right), dir)
      look.m.scale(look.s.setScalar(0.017 * scale.current * Math.min(1, Math.sin(Math.PI * t) * 8))).setPosition(pos.addScaledVector(up, 0.004))
      o.setMatrixAt(i, look.m)
    })
    o.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <lineSegments geometry={lines}><lineBasicMaterial color="#cfe6ee" transparent opacity={0.22} depthWrite={false} /></lineSegments>
      <instancedMesh ref={inst} args={[jet, undefined, TRAFFIC.length]} frustumCulled={false}><meshBasicMaterial color="#ffffff" side={THREE.DoubleSide} /></instancedMesh>
    </>
  )
}

export type GlobeRoute = { stops: string[]; on?: boolean }
type Frame = { x: number; y: number; size: number; avoid?: { x: number; y: number } }
type Drag = { held: boolean; x: number; y: number; pause: boolean; wake: () => void }
type SceneProps = { routes: GlobeRoute[]; frame: Frame; labels: string[]; tags: RefObject<Map<string, HTMLElement>>; drag: RefObject<Drag>; auto: boolean; paused: boolean; onReady: () => void; ready: boolean }

function Scene({ routes, frame, labels, tags, drag, auto, paused, onReady, ready }: SceneProps) {
  const { camera, size, invalidate } = useThree()
  // On a device that asks for less motion there is no swoop between routes, only the slow turn, which can be paused.
  const gentle = useMemo(calm, []), clock = useRef({ t: 0 })
  const outer = useRef<THREE.Group>(null), inner = useRef<THREE.Group>(null)
  const spin = useMemo(() => new THREE.Matrix3(), []), sun = useMemo(() => sunNow(Date.now()), []), scale = useRef(1)
  const active = routes.find((r) => r.on) ?? routes[0], key = active?.stops.join() ?? 'DAC'
  const goal = useMemo(() => {
    const pts = key.split(',').map(place)
    const mid = pts.reduce((a, b) => a.add(b), new THREE.Vector3()).add(place('DAC').multiplyScalar(0.35)).normalize()
    const spread = Math.max(0.02, ...pts.map((p) => p.angleTo(mid)))
    // Zoom so the route fills a third of the frame, within limits that keep the Earth recognisable.
    const s = Math.min(frame.size * 1.4, Math.max(frame.size, 0.27 / Math.sin(Math.min(spread, 1.4))))
    const focal = 0.5 / (Math.tan((FOV / 2) * RAD) * s)
    // Look from a little south, so routes arch above the ground.
    return { yaw: -Math.atan2(mid.x, mid.z), pitch: Math.asin(mid.y) - 0.3, dist: Math.sqrt(1 + focal * focal) }
  }, [key, frame.size])
  const now = useRef<Spin>(startSpin(goal))
  const names = useRef(new Map<string, { w: number; on: boolean; flip: boolean; since: number }>())

  useEffect(() => { now.current = { ...now.current, ...(gentle ? { ...goal, vYaw: 0, vPitch: 0, vDist: 0 } : {}), mode: 'fly', rest: 0 }; invalidate() }, [goal, gentle, invalidate])
  useEffect(() => { drag.current.wake = invalidate; invalidate() }, [drag, labels, size, ready, invalidate])
  useEffect(() => {
    // Measure names once per change, not on every frame: reading layout while moving is what makes a page stutter.
    const read = () => { for (const [c, el] of tags.current) { const was = names.current.get(c); names.current.set(c, { on: false, flip: false, since: 0, ...was, w: el.offsetWidth }); el.style.setProperty('--w', `${el.offsetWidth}px`) } invalidate() }
    read(); document.fonts?.ready.then(read)
  }, [labels, key, tags, size, invalidate])
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    cam.setViewOffset(size.width, size.height, -(frame.x - 0.5) * size.width, -(frame.y - 0.5) * size.height, size.width, size.height)
    return () => cam.clearViewOffset()
  }, [camera, size, frame.x, frame.y])

  const v = useMemo(() => new THREE.Vector3(), []), eye = useMemo(() => new THREE.Vector3(), [])
  const spots = useMemo(() => new Map(labels.map((c) => [c, place(c)])), [labels])
  useFrame((st, dt) => {
    const o = outer.current, i = inner.current, d = drag.current
    if (!o || !i || !ready) return
    // The ground stays under the finger: turn drag pixels into the angle they cover at the middle of the globe.
    const grip = (2 * Math.tan((FOV / 2) * RAD) * (now.current.dist - 1)) / size.height, dx = d.x * grip, dy = d.y * grip
    d.x = 0; d.y = 0
    if (!paused) clock.current.t += Math.min(dt, 0.1)
    const n = now.current = stepSpin(now.current, goal, { held: d.held, yaw: dx, pitch: dy, pause: d.pause || paused }, auto, dt)
    o.rotation.x = n.pitch; i.rotation.y = n.yaw
    st.camera.position.set(0, 0, n.dist); st.camera.lookAt(0, 0, 0)
    o.updateMatrixWorld(true); st.camera.updateMatrixWorld()
    spin.setFromMatrix4(i.matrixWorld)
    scale.current = Math.max(0.35, (n.dist - 1) / 2.4)

    // City names are real buttons laid over the canvas. They fade at the edge of the globe and never overlap.
    const taken: [number, number, number, number][] = [], w = size.width, h = size.height, t = performance.now()
    for (const code of labels) {
      const el = tags.current.get(code), m = names.current.get(code), spot = spots.get(code)
      if (!el || !m || !spot) continue
      v.copy(spot).applyMatrix4(i.matrixWorld)
      const facing = eye.copy(st.camera.position).sub(v).normalize().dot(v)
      v.project(st.camera)
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h, flip = x + m.w > w - 6
      if (!m.on && flip !== m.flip && t - m.since > 300) { m.flip = flip; el.toggleAttribute('data-flip', flip) }
      const gap = m.on ? 0 : 5
      const b: [number, number, number, number] = m.flip ? [x - m.w - gap, y - 13 - gap, x + 8 + gap, y + 13 + gap] : [x - 8 - gap, y - 13 - gap, x + m.w + gap, y + 13 + gap]
      const free = !(frame.avoid && b[0] < frame.avoid.x && y < frame.avoid.y) && b[0] > 4 && b[2] < w + 4 && y > 14 && y < h - 14
      const show = facing > (m.on ? 0.16 : 0.24) && free && !taken.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])
      // Once a name appears it stays for a moment, so names do not flicker as the globe turns.
      if (show !== m.on && t - m.since > (m.on ? 120 : 300)) { m.on = show; m.since = t; el.toggleAttribute('data-show', show) }
      if (m.on) taken.push(b)
      if (m.on || t - m.since < 400) el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`
    }
  })

  return (
    <>
      <Studio intensity={0.9} />
      <directionalLight position={[3, 4, 5]} intensity={2.2} />
      <group ref={outer}><group ref={inner}>
        <Suspense fallback={null}><Earth spin={spin} sun={sun} onReady={onReady} /></Suspense>
        <mesh scale={1.16}><sphereGeometry args={[1, 64, 48]} /><shaderMaterial args={[{ vertexShader: AIR_VS, fragmentShader: AIR_FS, uniforms: { sun: { value: sun }, spin: { value: spin } }, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }]} /></mesh>
        {ready && auto && <Traffic scale={scale} clock={clock} />}
        {ready && routes.map((r) => <Route key={`${r.stops.join()}${!!r.on}`} stops={r.stops} on={!!r.on} scale={scale} clock={clock} />)}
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
export function Globe({ routes, frame, onPick, label, fallback, auto = false }: { routes: GlobeRoute[]; frame: Frame; onPick?: (code: string) => void; label: string; fallback: React.ReactNode; auto?: boolean }) {
  const tags = useRef(new Map<string, HTMLElement>()), drag = useRef<Drag>({ held: false, x: 0, y: 0, pause: false, wake: () => {} }), last = useRef({ x: 0, y: 0 })
  const active = routes.find((r) => r.on) ?? routes[0], key = active?.stops.join() ?? ''
  const [held, setHeld] = useState(false), [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])
  const all = onPick ? ORDER.join() : [...new Set(routes.flatMap((r) => r.stops))].join()
  const labels = useMemo(() => [...new Set(`${key},${all}`.split(',').filter(Boolean))], [key, all])
  const [paused, setPaused] = useState(() => { try { return localStorage.getItem('kendro-globe') === 'paused' } catch { return false } })
  const flip = () => { setPaused(!paused); try { localStorage.setItem('kendro-globe', paused ? 'playing' : 'paused') } catch { /* private window: the choice lasts for this page */ } }
  const letGo = () => { drag.current.held = false; setHeld(false) }
  const shown = useMemo(() => { const known = new Set(AIRPORTS.map((a) => a.code)); return labels.filter((c) => known.has(c)) }, [labels])
  return (
    <div className={`globe ${held ? 'held' : ''} ${ready ? 'ready' : ''}`} role={onPick ? 'group' : 'img'} aria-label={label}
      onPointerDown={(e) => { if (e.button || (e.target as HTMLElement).closest('button')) return; last.current = { x: e.clientX, y: e.clientY }; drag.current.held = true; setHeld(true); e.currentTarget.setPointerCapture(e.pointerId) }}
      onPointerMove={(e) => { const d = drag.current; if (!d.held) return; d.x += e.clientX - last.current.x; d.y += e.clientY - last.current.y; last.current = { x: e.clientX, y: e.clientY }; d.wake() }}
      onPointerUp={letGo} onPointerCancel={letGo} onLostPointerCapture={letGo}
      onPointerOver={(e) => { drag.current.pause = e.pointerType === 'mouse' && !!(e.target as HTMLElement).closest('.globe-tags button') }} onPointerLeave={() => { drag.current.pause = false }}
      onFocus={(e) => { drag.current.pause = e.target.matches('.globe-tags :focus-visible') }} onBlur={() => { drag.current.pause = false }}>
      <Stage live fov={FOV} z={6} fallback={fallback}><Scene routes={routes} frame={frame} labels={shown} tags={tags} drag={drag} auto={auto} paused={paused} onReady={onReady} ready={ready} /></Stage>
      <div className="globe-tags">
        {shown.map((c) => {
          const set = (el: HTMLElement | null) => { if (el) tags.current.set(c, el); else tags.current.delete(c) }, on = active?.stops.includes(c) || c === 'DAC'
          return onPick && c !== 'DAC' ? <button key={c} type="button" ref={set} className={on ? 'on' : ''} aria-label={`Fly to ${airport(c).city}`} onClick={() => onPick(c)}><span>{airport(c).city}</span></button> : <i key={c} ref={set} className={on ? 'on' : ''}><span>{airport(c).city}</span></i>
        })}
      </div>
      {auto && ready && (
        <button type="button" className="globe-pause" onClick={flip} aria-label={paused ? 'Play the globe' : 'Pause the globe'} title={paused ? 'Play' : 'Pause'}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">{paused ? <path d="M8 5v14l11-7z" /> : <path d="M7 5h4v14H7zM13 5h4v14h-4z" />}</svg>
        </button>
      )}
    </div>
  )
}
