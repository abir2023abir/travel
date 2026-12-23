'use client'
import { ContactShadows } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { calm } from '../components/ui'
import { airline } from '../data/airlines'
import { Airliner } from './Airliner'
import { ease, Stage, Studio } from './stage'

function Plane({ code, box }: { code: string; box: RefObject<HTMLDivElement | null> }) {
  const g = useRef<THREE.Group>(null), still = useMemo(calm, []), turn = useRef(0), a = airline(code)
  const { size, pointer, invalidate } = useThree()
  useEffect(() => { turn.current = still ? 0 : -1.1; invalidate() }, [code, still, invalidate])
  useFrame(({ clock }, dt) => {
    const o = g.current
    if (!o) return
    const r = box.current?.getBoundingClientRect(), scroll = r && !still ? Math.min(1.2, Math.max(-1.2, (innerHeight / 2 - (r.top + r.height / 2)) / innerHeight)) : 0
    const t = still ? 0 : clock.elapsedTime
    turn.current = ease(turn.current, 0, 2.4, dt)
    // Scrolling walks you around the aircraft; the pointer leans it.
    o.rotation.y = ease(o.rotation.y, 0.92 + scroll * 1.5 + turn.current + pointer.x * 0.22, 6, dt)
    o.rotation.x = ease(o.rotation.x, 0.12 - pointer.y * 0.12, 4, dt)
    o.rotation.z = ease(o.rotation.z, -0.07 - scroll * 0.3 + Math.sin(t * 0.7) * 0.02, 4, dt)
    o.position.y = 0.12 + Math.sin(t * 0.9) * 0.045
  })
  const s = Math.min(1.28, (size.width / size.height) * 0.66)
  return <group scale={s}><group ref={g} rotation={[0.12, 0.92, -0.07]}><Airliner name={a.name} livery={{ body: '#ffffff', tail: a.color, accent: a.color2 }} /></group></group>
}
export function Hangar({ code }: { code: string }) {
  const box = useRef<HTMLDivElement>(null)
  return (
    <div className="hangar-stage" ref={box} role="img" aria-label={`3D model of a ${airline(code).name} aircraft`}>
      <Stage shadows fov={30} z={7} y={0.9} fallback={<p className="no3d">Your browser has 3D switched off, so the aircraft is not shown.</p>}>
        <Studio intensity={0.75} /><directionalLight position={[4, 7, 5]} intensity={2.4} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004}><orthographicCamera attach="shadow-camera" args={[-4, 4, 4, -4, 0.1, 20]} /></directionalLight>
        <Plane code={code} box={box} />
        <ContactShadows position={[0, -1.25, 0]} opacity={0.42} scale={11} blur={2.6} far={3} color="#0b2430" resolution={512} />
      </Stage>
    </div>
  )
}
