'use client'
import { usePathname } from 'next/navigation'
import { A } from '../lib/router'

const CREDITS: [string, string, string, string][] = [
  ['The Kaaba during Hajj', 'Adli Wahid, edited by Basile Morin', 'CC BY-SA 4.0', 'https://commons.wikimedia.org/w/index.php?curid=157575049'],
  ['Dubai skyline', 'Tim Reckmann', 'CC BY-SA 3.0', 'https://commons.wikimedia.org/wiki/File:Dubai_Skyline_mit_Burj_Khalifa_(18241030269).jpg'],
  ['Boudhanath Stupa', 'Vyacheslav Argenberg', 'CC BY 4.0', 'https://commons.wikimedia.org/w/index.php?curid=103068774'],
  ["Cox's Bazar beach", 'Md Faysal Ahmed', 'CC0', 'https://commons.wikimedia.org/w/index.php?curid=86639122'],
  ['Sreemangal tea garden', 'Mahfuzul Hasan', 'CC0', 'https://wordpress.org/photos/photo/29565f17b3/'],
  ['Petronas Towers', 'WordPress Photo Directory', 'CC0', 'https://wordpress.org/photos/'],
]
const Logo = () => <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true"><circle cx="11" cy="21" r="6" fill="currentColor" /><path d="M11 21 28 4" stroke="var(--line)" strokeWidth="4" /></svg>

export function Header() {
  const page = usePathname().split('/')[1] ?? '', on = (k: string) => (page === k ? 'page' as const : undefined)
  return (
    <header className="top"><div className="wrap">
      <A className="brand" href="/" aria-label="Kendro, home"><Logo /><span>Kendro</span></A>
      <nav aria-label="Main"><A href="/" aria-current={on('')}>Flights</A><A href="/my-booking" aria-current={on('my-booking')}>My booking</A><A href="/console" aria-current={on('console')}><span className="wide">Agency console</span><span className="slim">Console</span></A></nav>
    </div></header>
  )
}
export function Footer() {
  if (usePathname().startsWith('/console')) return null
  return (
    <footer className="foot"><div className="wrap">
      <p className="foot-name" lang="bn">কেন্দ্র</p>
      <div className="foot-cols">
        <p>Kendro means “centre”. Every journey here is measured from Dhaka.</p>
        <nav aria-label="Footer"><A href="/">Search flights</A><A href="/my-booking">My booking</A><A href="/console">Agency console</A></nav>
        <details><summary>Photo and map credits</summary><ul>{CREDITS.map(([t, by, lic, url]) => <li key={t}><a href={url} target="_blank" rel="noreferrer">{t}</a> by {by}, {lic}</li>)}<li>Earth by day and night: NASA Blue Marble and Black Marble</li><li>Coastlines from Natural Earth, public domain</li></ul></details>
      </div>
    </div></footer>
  )
}
