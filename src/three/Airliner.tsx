'use client'
import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import * as THREE from 'three'

export type Livery = { body: string; tail: string; accent: string }
const wing = (pts: [number, number][], depth: number) => {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: depth * 0.45, bevelSegments: 3, curveSegments: 4 })
  g.translate(0, 0, -depth / 2)
  return g
}

/** The airline name painted along both sides, wrapped around the fuselage. */
function Title({ name, color }: { name: string; color: string }) {
  const { invalidate } = useThree()
  const { sides, map } = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 128
    const x = c.getContext('2d')!; x.fillStyle = color; x.textBaseline = 'middle'
    x.font = "700 104px 'Anek Latin Variable', sans-serif"; const w = Math.min(1000, x.measureText(name).width); x.fillText(name, 8, 72, 1000)
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8
    const sides = [1, -1].map((s) => {
      const g = new THREE.PlaneGeometry(1.2, 0.15, 1, 8), p = g.attributes.position as THREE.BufferAttribute, r = 0.2325, back = (w / 1024) * 1.2
      for (let i = 0; i < p.count; i++) { const a = 0.62 + p.getY(i) / r, u = p.getX(i) + 0.6; p.setXYZ(i, s * r * Math.cos(a), r * Math.sin(a), s > 0 ? 1.16 - u : 1.16 - back + u) }
      g.computeVertexNormals(); return g
    })
    return { sides, map }
  }, [name, color])
  useEffect(() => { invalidate(); return () => { map.dispose(); sides.forEach((g) => g.dispose()) } }, [map, sides, invalidate])
  return <>{sides.map((g, i) => <mesh key={i} geometry={g}><meshStandardMaterial map={map} transparent roughness={0.4} side={THREE.DoubleSide} depthWrite={false} /></mesh>)}</>
}

/** A twin-engine airliner modelled in code. Nose points to +z, up is +y, about 4 units long. */
export function Airliner({ livery, name, detail = true }: { livery: Livery; name?: string; detail?: boolean }) {
  const g = useMemo(() => {
    const R = 0.23, prof: THREE.Vector2[] = [new THREE.Vector2(0.0001, -2.05)]
    for (let i = 1; i <= 14; i++) { const t = i / 14; prof.push(new THREE.Vector2(R * Math.pow(Math.sin((t * Math.PI) / 2), 0.8), -2.05 + t * 1.15)) }
    prof.push(new THREE.Vector2(R, 1.25))
    for (let i = 1; i <= 16; i++) { const t = i / 16; prof.push(new THREE.Vector2(Math.max(0.0001, R * Math.sqrt(1 - Math.pow(t, 2.1))), 1.25 + t * 0.62)) }
    const body = new THREE.LatheGeometry(prof, detail ? 56 : 20)
    body.rotateX(Math.PI / 2)
    // Lift the tail cone the way a real fuselage sweeps up at the back.
    const p = body.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z < -0.9) p.setY(i, p.getY(i) + Math.pow((-0.9 - z) / 1.15, 1.7) * 0.15) }
    body.computeVertexNormals()
    const main = wing([[0.1, 0.62], [2.02, -0.62], [2.1, -0.86], [1.98, -0.86], [0.78, -0.42], [0.1, -0.4]], 0.04)
    main.rotateX(Math.PI / 2)
    const stab = wing([[0.05, 0.3], [0.78, -0.18], [0.8, -0.34], [0.05, -0.18]], 0.022)
    stab.rotateX(Math.PI / 2)
    const fin = wing([[0.42, 0], [-0.12, 0.78], [-0.42, 0.78], [-0.3, 0]], 0.03)
    fin.rotateY(-Math.PI / 2)
    const stripe = wing([[0.16, 0.12], [-0.12, 0.52], [-0.4, 0.62], [-0.33, 0.2]], 0.034)
    stripe.rotateY(-Math.PI / 2)
    const tip = wing([[0.1, 0], [-0.1, 0.3], [-0.19, 0.3], [-0.14, 0]], 0.014)
    tip.rotateY(-Math.PI / 2)
    const cowl = new THREE.LatheGeometry([[0.085, -0.3], [0.12, -0.12], [0.135, 0.12], [0.128, 0.24], [0.112, 0.27], [0.104, 0.22], [0.1, 0.05]].map(([x, y]) => new THREE.Vector2(x, y)), detail ? 32 : 12)
    cowl.rotateX(Math.PI / 2)
    const win = new THREE.InstancedMesh(new THREE.BoxGeometry(0.008, 0.042, 0.026), new THREE.MeshStandardMaterial({ color: '#0b2430', roughness: 0.15, metalness: 0.4 }), 68)
    const m = new THREE.Matrix4()
    for (let i = 0; i < 34; i++) for (const s of [0, 1]) { const y = 0.052; m.makeRotationZ(0); m.setPosition((s ? 1 : -1) * Math.sqrt(R * R - y * y), y, 1.2 - i * 0.062); win.setMatrixAt(i * 2 + s, m) }
    // Cockpit glass follows the nose: four panes cut from the same curve, a hair above the skin.
    const droop = (g: THREE.BufferGeometry) => { const q = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < q.count; i++) { const z = q.getZ(i); if (z > 1.25) q.setY(i, q.getY(i) - Math.pow((z - 1.25) / 0.62, 2) * 0.06) } g.computeVertexNormals(); return g }
    droop(body)
    const glass = [-0.86, -0.42, 0.02, 0.46].map((from, i) => {
      const rim = Array.from({ length: 7 }, (_, k) => { const t = (i === 0 || i === 3 ? 0.36 : 0.42) + (k / 6) * 0.2; return new THREE.Vector2(R * Math.sqrt(1 - Math.pow(t, 2.1)) + 0.002, 1.25 + t * 0.62) })
      return droop(new THREE.LatheGeometry(rim, 8, Math.PI + from, 0.4).rotateX(Math.PI / 2))
    })
    return { body, main, stab, fin, stripe, tip, cowl, win, glass }
  }, [detail])
  const white = <meshPhysicalMaterial color={livery.body} roughness={0.24} metalness={0.05} clearcoat={1} clearcoatRoughness={0.12} />
  const metal = <meshStandardMaterial color="#c3ced3" roughness={0.32} metalness={0.55} />
  const paint = <meshPhysicalMaterial color={livery.tail} roughness={0.28} clearcoat={1} clearcoatRoughness={0.15} />
  return (
    <group>
      <mesh geometry={g.body} castShadow receiveShadow>{white}</mesh>
      {g.glass.map((x, i) => <mesh key={i} geometry={x}><meshStandardMaterial color="#0b2430" roughness={0.08} metalness={0.5} side={THREE.DoubleSide} /></mesh>)}
      {name && <Title name={name} color={livery.tail} />}
      {detail && <primitive object={g.win} />}
      {[1, -1].map((s) => (
        <group key={s} scale={[s, 1, 1]}>
          <mesh geometry={g.main} position={[0.06, -0.1, 0.08]} rotation={[0, 0, 0.085]} castShadow receiveShadow><meshStandardMaterial color="#c3ced3" roughness={0.32} metalness={0.55} side={THREE.DoubleSide} /></mesh>
          <mesh geometry={g.tip} position={[2.09, 0.072, -0.66]} rotation={[0, 0, -0.22]} castShadow><meshPhysicalMaterial color={livery.tail} roughness={0.28} side={THREE.DoubleSide} /></mesh>
          <mesh geometry={g.stab} position={[0.05, 0.13, -1.62]} rotation={[0, 0, 0.1]} castShadow><meshStandardMaterial color="#c3ced3" roughness={0.32} metalness={0.55} side={THREE.DoubleSide} /></mesh>
          <group position={[0.74, -0.22, 0.33]}>
            <mesh geometry={g.cowl} castShadow><meshPhysicalMaterial color={livery.tail} roughness={0.28} clearcoat={1} side={THREE.DoubleSide} /></mesh>
            <mesh position={[0, 0, 0.1]}><circleGeometry args={[0.103, 28]} /><meshStandardMaterial color="#152b35" metalness={0.7} roughness={0.35} /></mesh>
            <mesh position={[0, 0, 0.13]} rotation={[Math.PI / 2, 0, 0]}><coneGeometry args={[0.032, 0.08, 18]} />{metal}</mesh>
            <mesh position={[0, 0.13, -0.05]}><boxGeometry args={[0.022, 0.12, 0.34]} />{metal}</mesh>
          </group>
        </group>
      ))}
      <mesh geometry={g.fin} position={[0, 0.2, -1.55]} castShadow>{paint}</mesh>
      <mesh geometry={g.stripe} position={[0, 0.2, -1.55]}><meshPhysicalMaterial color={livery.accent} roughness={0.3} clearcoat={1} /></mesh>
    </group>
  )
}
