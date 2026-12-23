'use client'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { calm } from '../components/ui'

let supported: boolean | null = null
export function hasWebGL() {
  if (supported !== null) return supported
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    supported = !!gl
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch { supported = false }
  return supported
}

/** Soft studio light for metal and paint, generated in the browser (no HDR download). */
export function Studio({ intensity = 0.7 }: { intensity?: number }) {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl), room = new RoomEnvironment(), rt = pm.fromScene(room, 0.04)
    scene.environment = rt.texture; scene.environmentIntensity = intensity
    return () => { scene.environment = null; rt.dispose(); pm.dispose(); room.dispose() }
  }, [gl, scene, intensity])
  return null
}

class Guard extends Component<{ fallback: ReactNode; children: ReactNode }, { bad: boolean }> {
  override state = { bad: false }
  static getDerivedStateFromError() { return { bad: true } }
  override render() { return this.state.bad ? this.props.fallback : this.props.children }
}

/** Lowers the sharpness a step when a phone cannot keep up. If a step does not help, the browser itself is
 *  capping the rate (battery saver), so the sharpness comes back and stays. */
function Pace({ onSlow, onCapped }: { onSlow: () => void; onCapped: () => void }) {
  const m = useRef({ t: 0, n: 0, slow: 0, warm: 0, before: 0, done: false })
  useFrame((_, dt) => {
    const q = m.current
    if (q.done) return
    if (dt > 0.3) { q.t = 0; q.n = 0; return } // back from a hidden tab or off screen
    if (q.warm < 2) { q.warm += dt; return }
    q.t += dt; q.n++
    if (q.t < 1) return
    const fps = q.n / q.t
    q.slow = fps < 48 ? q.slow + 1 : 0; q.t = 0; q.n = 0
    if (q.slow < 2) return
    if (q.before && fps < q.before * 1.08) { q.done = true; onCapped(); return }
    q.before = fps; q.slow = 0; q.warm = 0; onSlow()
  })
  return null
}

/** A canvas that is made shortly before it is needed, stops drawing off screen, and falls back when WebGL is missing. */
export function Stage({ children, fallback, fov = 28, z = 6, y = 0, shadows, live = false, className = '' }: { children: ReactNode; fallback: ReactNode; fov?: number; z?: number; y?: number; shadows?: boolean; /** Keeps moving even when the device asks for less motion. The caller must offer a pause button or keep the motion slight. */ live?: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false), [seen, setSeen] = useState(false), [lost, setLost] = useState(false)
  const sharp = useMemo(() => Math.min(devicePixelRatio || 1, 1.75), []), [dpr, setDpr] = useState(sharp)
  const still = useMemo(calm, []) && !live, ok = useMemo(hasWebGL, [])
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const a = new IntersectionObserver(([e]) => { if (e?.isIntersecting) setNear(true) }, { rootMargin: '900px 0px' })
    const b = new IntersectionObserver(([e]) => setSeen(!!e?.isIntersecting))
    a.observe(el); b.observe(el)
    return () => { a.disconnect(); b.disconnect() }
  }, [])
  return (
    <div ref={ref} className={`stage ${className}`}>
      {!ok || lost ? fallback : near && (
        <Guard fallback={fallback}>
          <Canvas shadows={shadows ? 'percentage' : false} dpr={dpr} frameloop={still ? 'demand' : seen ? 'always' : 'never'} camera={{ fov, position: [0, y, z], near: 0.05, far: 60 }}
            gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
            onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', (e) => { if (gl.domElement.isConnected) { e.preventDefault(); setLost(true) } })}>
            {!still && <Pace onSlow={() => setDpr((d) => Math.max(0.75, d - 0.25))} onCapped={() => setDpr(sharp)} />}
            {children}
          </Canvas>
        </Guard>
      )}
    </div>
  )
}
/** Frame-rate independent easing. */
export const ease = (a: number, b: number, speed: number, dt: number) => a + (b - a) * (1 - Math.exp(-speed * Math.min(dt, 0.1)))
