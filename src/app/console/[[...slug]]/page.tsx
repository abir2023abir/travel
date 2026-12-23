import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ConsoleView } from '../../../views'

export const metadata: Metadata = { title: 'Agency console' }
export default async function Page({ params }: { params: Promise<{ slug?: string[] }> }) {
  const parts = (await params).slug ?? []
  if (parts[0] && !['bookings', 'fares', 'wallet'].includes(parts[0])) notFound()
  return <ConsoleView parts={parts} />
}
