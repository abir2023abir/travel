'use client'
import { ContactShadows, RoundedBox } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { calm } from '../components/ui'
import { ease, Stage, Studio } from './stage'

type Bag = { w: number; h: number; d: number; x: number; z: number; turn: number; color: string }
function Case({ bag, delay }: { bag: Bag; delay: number }) {
  const g = useRef<THREE.Group>(null), still = useMemo(calm, []), s = useRef({ y: still ? 0 : 3.4 + delay, v: 0, wait: delay })
  useFrame((_, raw) => {
    const o = g.current, q = s.current
    if (!o) return
    let dt = Math.min(raw, 0.05)
    if (!still) {
      if (q.wait > 0) q.wait -= dt
      // A real little drop: gravity, then a bounce that loses energy on each touch.
      else for (const sub = dt / 4; dt > 1e-6; dt -= sub) { q.v -= 15 * sub; q.y += q.v * sub; if (q.y < 0) { q.y = 0; q.v = q.v < -0.5 ? -q.v * 0.34 : 0 } }
    }
    o.position.y = q.y + bag.h / 2 + 0.07
    o.rotation.z = Math.min(0.2, q.y * 0.12) * (bag.x > 0 ? -1 : 1)
  })
  const ribs = Math.floor(bag.w / 0.14)
  return (
    <group ref={g} position={[bag.x, 4, bag.z]} rotation={[0, bag.turn, 0]}>
      <RoundedBox args={[bag.w, bag.h, bag.d]} radius={0.09} smoothness={5} castShadow receiveShadow><meshPhysicalMaterial color={bag.color} roughness={0.36} clearcoat={0.7} clearcoatRoughness={0.25} /></RoundedBox>
      {Array.from({ length: ribs }, (_, i) => <RoundedBox key={i} args={[0.055, bag.h - 0.2, bag.d + 0.034]} radius={0.017} smoothness={3} position={[(i - (ribs - 1) / 2) * 0.14, 0, 0]} castShadow><meshPhysicalMaterial color={bag.color} roughness={0.3} clearcoat={0.8} /></RoundedBox>)}
      <mesh><boxGeometry args={[bag.w + 0.006, bag.h - 0.12, 0.026]} /><meshStandardMaterial color="#0b2430" roughness={0.5} /></mesh>
      {[-1, 1].map((k) => <mesh key={k} position={[k * bag.w * 0.2, bag.h / 2 + 0.16, 0]}><cylinderGeometry args={[0.014, 0.014, 0.34, 12]} /><meshStandardMaterial color="#d5dee2" metalness={0.9} roughness={0.22} /></mesh>)}
      <RoundedBox args={[bag.w * 0.4 + 0.07, 0.05, 0.06]} radius={0.022} position={[0, bag.h / 2 + 0.34, 0]} castShadow><meshStandardMaterial color="#0b2430" roughness={0.45} /></RoundedBox>
      {[-1, 1].flatMap((a) => [-1, 1].map((b) => <mesh key={`${a}${b}`} position={[a * (bag.w / 2 - 0.12), -bag.h / 2 - 0.025, b * (bag.d / 2 - 0.09)]} rotation={[0, 0, Math.PI / 2]} castShadow><cylinderGeometry args={[0.047, 0.047, 0.055, 18]} /><meshStandardMaterial color="#14333f" roughness={0.6} /></mesh>))}
    </group>
  )
}

function Turntable({ kg, cabin }: { kg: number; cabin: number }) {
  const g = useRef<THREE.Group>(null), still = useMemo(calm, []), { pointer, invalidate, size } = useThree()
  useEffect(() => invalidate(), [kg, invalidate])
  const bags = useMemo(() => {
    const out: Bag[] = [{ w: 0.62, h: 0.86, d: 0.34, x: 0.95, z: 0.42, turn: -0.42, color: '#e9eff1' }]
    if (kg >= 40) out.push({ w: 0.98, h: 1.5, d: 0.46, x: -0.72, z: -0.12, turn: 0.3, color: '#b4005a' }, { w: 0.78, h: 1.14, d: 0.4, x: 0.28, z: -0.36, turn: -0.12, color: '#2f7892' })
    else if (kg >= 30) out.push({ w: 0.98, h: 1.5, d: 0.46, x: -0.2, z: -0.12, turn: 0.3, color: '#b4005a' })
    else if (kg > 0) out.push({ w: 0.78, h: 1.14, d: 0.4, x: -0.1, z: -0.05, turn: 0.3, color: '#b4005a' })
    return out
  }, [kg])
  useFrame(({ clock }, dt) => { if (g.current && !still) g.current.rotation.y = ease(g.current.rotation.y, pointer.x * 0.55 + Math.sin(clock.elapsedTime * 0.4) * 0.09, 3.6, dt) })
  const s = Math.min(1.12, (size.width / size.height) * 0.9)
  return <group ref={g} position={[-0.05, -0.98, 0]} scale={s}>{bags.map((b, i) => <Case key={`${kg}-${cabin}-${i}`} bag={b} delay={i * 0.16} />)}</group>
}
export function Luggage({ kg, cabin }: { kg: number; cabin: number }) {
  return (
    <div className="bags3d" role="img" aria-label={`${kg ? `${kg} kilos of checked baggage` : 'No checked baggage'} and a ${cabin} kilo cabin bag`}>
      <Stage shadows fov={30} z={5.6} y={0.7} fallback={<p className="no3d">{kg} kg checked, {cabin} kg cabin</p>}>
        <Studio intensity={0.6} /><directionalLight position={[3, 6, 4]} intensity={2.3} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} />
        <Turntable kg={kg} cabin={cabin} />
        <ContactShadows position={[0, -0.98, 0]} opacity={0.5} scale={7} blur={2} far={2.4} color="#0b2430" resolution={512} />
      </Stage>
    </div>
  )
}
