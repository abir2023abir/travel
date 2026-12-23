'use client'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useEffect, type ComponentProps } from 'react'

type Nav = Pick<ReturnType<typeof useRouter>, 'push' | 'replace'>
let nav: Nav | null = null
/** Mounted once in the layout so plain functions can navigate without a hook. */
export function RouterBridge() {
  const router = useRouter()
  useEffect(() => { nav = router }, [router])
  return null
}
export const go = (to: string, replace = false) => { if (!nav) location.assign(to); else if (replace) nav.replace(to); else nav.push(to) }
export function useRoute() {
  const path = usePathname(), query = useSearchParams()
  return { path, parts: path.split('/').filter(Boolean), query: new URLSearchParams(query.toString()) }
}
export const A = (p: ComponentProps<typeof Link>) => <Link prefetch={false} {...p} />
export const qs = (o: Record<string, string | number | undefined>) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)])).toString()
