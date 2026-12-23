'use client'
import dynamic from 'next/dynamic'
import { Suspense } from 'react'
import { useRoute } from '../lib/router'

// Fares, bookings and margins live in the visitor's browser, so these views render there and not on the server.
const Wait = () => <div className="wait" role="status"><span className="sr">Loading</span></div>
const HomeWait = () => <section className="hero"><div className="hero-text"><h1>Fly from Dhaka to anywhere</h1><p>Compare fares in taka, choose your seat, then pay now or hold the ticket for 24 hours.</p></div></section>
const Home = dynamic(() => import('./Home'), { ssr: false, loading: HomeWait })
const Results = dynamic(() => import('./Results'), { ssr: false, loading: Wait })
const Book = dynamic(() => import('./Book'), { ssr: false, loading: Wait })
const Trip = dynamic(() => import('./Trip'), { ssr: false, loading: Wait })
const Mine = dynamic(() => import('./Trip').then((m) => m.MyBooking), { ssr: false, loading: Wait })
const Console = dynamic(() => import('./Console'), { ssr: false, loading: Wait })

const Search = () => <Results query={useRoute().query} />
const Checkout = () => <Book query={useRoute().query} />
export const HomeView = () => <Home />
export const SearchView = () => <Suspense fallback={<Wait />}><Search /></Suspense>
export const BookView = () => <Suspense fallback={<Wait />}><Checkout /></Suspense>
export const TripView = ({ pnr }: { pnr: string }) => <Trip key={pnr} pnr={pnr} />
export const MyBookingView = () => <Mine />
export const ConsoleView = ({ parts }: { parts: string[] }) => <Console parts={['console', ...parts]} />
