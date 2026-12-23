import type { Metadata } from 'next'
import { TripView } from '../../../views'

export const metadata: Metadata = { title: 'Your ticket' }
export default async function Page({ params }: { params: Promise<{ pnr: string }> }) { return <TripView pnr={(await params).pnr} /> }
