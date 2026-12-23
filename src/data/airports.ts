export type Airport = { code: string; city: string; name: string; country: string; lat: number; lon: number; tz: string }

const rows: [string, string, string, string, number, number, string][] = [
  ['DAC', 'Dhaka', 'Hazrat Shahjalal International', 'Bangladesh', 23.8433, 90.3978, 'Asia/Dhaka'],
  ['CXB', "Cox's Bazar", "Cox's Bazar Airport", 'Bangladesh', 21.4522, 91.9639, 'Asia/Dhaka'],
  ['CGP', 'Chattogram', 'Shah Amanat International', 'Bangladesh', 22.2496, 91.8133, 'Asia/Dhaka'],
  ['ZYL', 'Sylhet', 'Osmani International', 'Bangladesh', 24.9632, 91.8668, 'Asia/Dhaka'],
  ['JSR', 'Jashore', 'Jashore Airport', 'Bangladesh', 23.1838, 89.1608, 'Asia/Dhaka'],
  ['SPD', 'Saidpur', 'Saidpur Airport', 'Bangladesh', 25.7592, 88.9089, 'Asia/Dhaka'],
  ['RJH', 'Rajshahi', 'Shah Makhdum Airport', 'Bangladesh', 24.4372, 88.6165, 'Asia/Dhaka'],
  ['BZL', 'Barishal', 'Barishal Airport', 'Bangladesh', 22.801, 90.3012, 'Asia/Dhaka'],
  ['JED', 'Jeddah', 'King Abdulaziz International', 'Saudi Arabia', 21.6796, 39.1565, 'Asia/Riyadh'],
  ['MED', 'Madinah', 'Prince Mohammad bin Abdulaziz', 'Saudi Arabia', 24.5534, 39.7051, 'Asia/Riyadh'],
  ['RUH', 'Riyadh', 'King Khalid International', 'Saudi Arabia', 24.9576, 46.6988, 'Asia/Riyadh'],
  ['DXB', 'Dubai', 'Dubai International', 'United Arab Emirates', 25.2532, 55.3657, 'Asia/Dubai'],
  ['DOH', 'Doha', 'Hamad International', 'Qatar', 25.2731, 51.6081, 'Asia/Qatar'],
  ['KWI', 'Kuwait City', 'Kuwait International', 'Kuwait', 29.2266, 47.9689, 'Asia/Kuwait'],
  ['MCT', 'Muscat', 'Muscat International', 'Oman', 23.5933, 58.2844, 'Asia/Muscat'],
  ['KUL', 'Kuala Lumpur', 'Kuala Lumpur International', 'Malaysia', 2.7456, 101.7099, 'Asia/Kuala_Lumpur'],
  ['SIN', 'Singapore', 'Changi Airport', 'Singapore', 1.3644, 103.9915, 'Asia/Singapore'],
  ['BKK', 'Bangkok', 'Suvarnabhumi Airport', 'Thailand', 13.69, 100.7501, 'Asia/Bangkok'],
  ['CCU', 'Kolkata', 'Netaji Subhas Chandra Bose', 'India', 22.6547, 88.4467, 'Asia/Kolkata'],
  ['DEL', 'Delhi', 'Indira Gandhi International', 'India', 28.5562, 77.1, 'Asia/Kolkata'],
  ['KTM', 'Kathmandu', 'Tribhuvan International', 'Nepal', 27.6966, 85.3591, 'Asia/Kathmandu'],
  ['MLE', 'Malé', 'Velana International', 'Maldives', 4.1918, 73.5291, 'Indian/Maldives'],
  ['CAN', 'Guangzhou', 'Baiyun International', 'China', 23.3924, 113.2988, 'Asia/Shanghai'],
  ['NRT', 'Tokyo', 'Narita International', 'Japan', 35.772, 140.3929, 'Asia/Tokyo'],
  ['SYD', 'Sydney', 'Kingsford Smith', 'Australia', -33.9399, 151.1753, 'Australia/Sydney'],
  ['IST', 'Istanbul', 'Istanbul Airport', 'Türkiye', 41.2753, 28.7519, 'Europe/Istanbul'],
  ['FCO', 'Rome', 'Leonardo da Vinci–Fiumicino', 'Italy', 41.8003, 12.2389, 'Europe/Rome'],
  ['LHR', 'London', 'Heathrow Airport', 'United Kingdom', 51.47, -0.4543, 'Europe/London'],
  ['JFK', 'New York', 'John F. Kennedy International', 'United States', 40.6413, -73.7781, 'America/New_York'],
  ['YYZ', 'Toronto', 'Pearson International', 'Canada', 43.6777, -79.6248, 'America/Toronto'],
]

export const AIRPORTS: Airport[] = rows.map(([code, city, name, country, lat, lon, tz]) => ({ code, city, name, country, lat, lon, tz }))
const byCode = new Map(AIRPORTS.map((a) => [a.code, a]))
export const isAirport = (code: string | null | undefined): code is string => !!code && byCode.has(code)
export function airport(code: string): Airport {
  const a = byCode.get(code)
  if (!a) throw new Error(`Unknown airport ${code}`)
  return a
}
export const isDomestic = (from: string, to: string) => airport(from).country === 'Bangladesh' && airport(to).country === 'Bangladesh'
