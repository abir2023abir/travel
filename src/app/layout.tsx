import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import '@fontsource-variable/anek-latin/standard.css'
import '@fontsource-variable/anek-bangla/wght.css'
import '../styles.css'
import '../depth.css'
import { Footer, Header } from '../components/Shell'
import { RouterBridge } from '../lib/router'

export const metadata: Metadata = {
  title: { default: 'Kendro: flights from Dhaka (demo)', template: '%s (Kendro demo)' },
  description: 'A demo online travel agency: search, fares, seats, tickets and the agency console behind them.',
  robots: { index: false, follow: false },
}
export const viewport: Viewport = { themeColor: '#0b2430' }

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en"><body>
      <a className="skip" href="#main">Skip to content</a>
      <p className="demo-bar">Demo website. Airlines, fares and tickets are samples and no payment is taken.</p>
      <RouterBridge />
      <Header />
      <main id="main" tabIndex={-1}>{children}</main>
      <Footer />
    </body></html>
  )
}
