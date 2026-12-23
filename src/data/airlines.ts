// These airlines are invented for the demo. A live supplier feed replaces this file.
export type Airline = {
  code: string; name: string; hub: string; network: string[]; price: number; lowCost: boolean
  color: string; color2: string; mark: 'wave' | 'bars' | 'sun' | 'crescent' | 'peak' | 'split'
}
const DOM = ['CXB', 'CGP', 'ZYL', 'JSR', 'SPD', 'RJH', 'BZL']

export const AIRLINES: Airline[] = [
  { code: 'PDM', name: 'Padma Air', hub: 'DAC', price: 1.04, lowCost: false, color: '#00664f', color2: '#e8402a', mark: 'sun',
    network: [...DOM, 'CCU', 'DEL', 'KTM', 'BKK', 'KUL', 'SIN', 'DXB', 'JED', 'MED', 'RUH', 'KWI', 'LHR', 'CAN'] },
  { code: 'MGN', name: 'Meghna Airways', hub: 'DAC', price: 0.98, lowCost: false, color: '#123f8c', color2: '#7cc4ee', mark: 'wave',
    network: ['CXB', 'CGP', 'ZYL', 'JSR', 'SPD', 'RJH', 'CCU', 'BKK', 'KUL', 'SIN', 'DXB', 'MCT', 'JED', 'DOH', 'MLE', 'CAN'] },
  { code: 'JMN', name: 'Jamuna Connect', hub: 'DAC', price: 0.86, lowCost: true, color: '#e2561b', color2: '#ffd166', mark: 'split',
    network: [...DOM, 'CCU', 'KTM', 'BKK', 'KUL'] },
  { code: 'GCR', name: 'Gulf Crescent', hub: 'DXB', price: 1.1, lowCost: false, color: '#a01622', color2: '#f3d7a6', mark: 'crescent',
    network: ['DAC', 'CGP', 'ZYL', 'JED', 'MED', 'RUH', 'KWI', 'MCT', 'DEL', 'KTM', 'MLE', 'IST', 'FCO', 'LHR', 'JFK', 'YYZ', 'BKK', 'KUL', 'SIN'] },
  { code: 'PRC', name: 'Pearl Coast Air', hub: 'DOH', price: 1.13, lowCost: false, color: '#5d1a3f', color2: '#d9c3d0', mark: 'sun',
    network: ['DAC', 'JED', 'MED', 'RUH', 'KWI', 'MCT', 'DEL', 'KTM', 'IST', 'FCO', 'LHR', 'JFK', 'YYZ', 'BKK', 'KUL'] },
  { code: 'HJW', name: 'Hejaz Wings', hub: 'JED', price: 0.99, lowCost: false, color: '#1f7a3d', color2: '#e7efe0', mark: 'bars',
    network: ['DAC', 'CGP', 'RUH', 'MED', 'DXB', 'KWI', 'IST', 'LHR', 'FCO', 'KUL', 'JFK'] },
  { code: 'STR', name: 'Straits Air', hub: 'KUL', price: 0.88, lowCost: true, color: '#c81d25', color2: '#ffffff', mark: 'split',
    network: ['DAC', 'CCU', 'DEL', 'KTM', 'BKK', 'SIN', 'CAN', 'NRT', 'SYD', 'MLE'] },
  { code: 'MPA', name: 'Merlin Pacific', hub: 'SIN', price: 1.16, lowCost: false, color: '#14284b', color2: '#e6b34a', mark: 'peak',
    network: ['DAC', 'CCU', 'DEL', 'BKK', 'KUL', 'CAN', 'NRT', 'SYD', 'MLE'] },
  { code: 'SMB', name: 'Siam Blue', hub: 'BKK', price: 1.01, lowCost: false, color: '#1677c4', color2: '#f7d9ea', mark: 'peak',
    network: ['DAC', 'CGP', 'CCU', 'DEL', 'KTM', 'KUL', 'SIN', 'CAN', 'NRT', 'SYD', 'MLE'] },
  { code: 'BSP', name: 'Bosphor Air', hub: 'IST', price: 1.05, lowCost: false, color: '#0f6f78', color2: '#f4f0e6', mark: 'wave',
    network: ['DAC', 'DEL', 'KTM', 'DXB', 'JED', 'FCO', 'LHR', 'JFK', 'YYZ'] },
]
const byCode = new Map(AIRLINES.map((a) => [a.code, a]))
export function airline(code: string): Airline {
  const a = byCode.get(code)
  if (!a) throw new Error(`Unknown airline ${code}`)
  return a
}
