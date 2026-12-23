import type { Metadata } from 'next'
import { MyBookingView } from '../../views'

export const metadata: Metadata = { title: 'My booking' }
export default function Page() { return <MyBookingView /> }
