import type { Metadata } from 'next'
import { SearchView } from '../../views'

export const metadata: Metadata = { title: 'Flights' }
export default function Page() { return <SearchView /> }
