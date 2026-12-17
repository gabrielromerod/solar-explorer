// Example results. They are replaced by the rules in shared/insights/.
// The numbers come from the worked examples in docs/plan.md.

export const changes = [
  {
    icon: 'dryer',
    title: 'Dry clothes before 4 pm',
    how: '5 weekday loads × 2.15 kWh × 26¢',
    dollars: 12,
  },
  {
    icon: 'dishwasher',
    title: 'Run the dishwasher after 9 pm',
    how: 'Every weeknight × 1.1 kWh × 26¢',
    dollars: 6,
  },
] as const

export const billChange = [
  { title: 'You used 35 fewer kWh', value: '−$14' },
  { title: 'You used more of it from 4 to 9 pm', value: '+$24' },
  { title: 'SCE’s prices', value: '$0' },
]

export const solarMade = 780
export const solarUse = [
  { icon: 'home', title: 'Used at home right away', kwh: 510 },
  { icon: 'grid', title: 'Sent to SCE', kwh: 270 },
] as const

export const evening = { use: 38, cost: 52 }

export const battery = {
  solar: [
    ['Cash', '$9,320 behind', '$6,552 behind', '$8,216 behind'],
    ['Loan at 5.24%', '$14,790 behind', '$12,852 behind', '$14,517 behind'],
    ['Lease pays off under', '$37 a month', '$36 a month', '$36 a month'],
  ],
  noSolar: [
    ['Cash', '$8,355 behind', '$5,031 behind', '$6,084 behind'],
    ['Loan at 5.24%', '$13,825 behind', '$11,331 behind', '$12,384 behind'],
    ['Lease pays off under', '$44 a month', '$44 a month', '$44 a month'],
  ],
}

export const months = [
  ['August 2026', '620 kWh', '$248.64', '22%'],
  ['September 2026', '585 kWh', '$258.96', '38%'],
]
