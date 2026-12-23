import type { Metadata } from 'next'
import { BookView } from '../../views'

export const metadata: Metadata = { title: 'Book your trip' }
export default function Page() { return <BookView /> }
