const paths = {
  panels: 'M5 5h14l3 13H2zM12 5v13M3.6 11.5h16.8M12 18v3M8 21h8',
  bill: 'M6 2h9l4 4v16l-2.6-1.6L13.8 22l-2.6-1.6L8.6 22 6 20.4zM10 9h5M10 13h5',
  home: 'M3 11 12 3l9 8M5.5 9v12h13V9M10 21v-6h4v6',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3.5 2',
  upgrade: 'M12 20V5M5.5 11.5 12 5l6.5 6.5M4 21h16',
  battery: 'M7 5h10v17H7zM10 2h4v3h-4zM13 9l-3 5h4l-3 5',
  car: 'M3 17v-4.5L5.5 7h13l2.5 5.5V17zM3 12.5h18M5 17v3h2.5v-3M16.5 17v3H19v-3M6.5 15h2M15.5 15h2',
  dryer:
    'M4 2h16v20H4zM4 7h16M17 14.5a5 5 0 1 1-10 0 5 5 0 0 1 10 0M7 4.5h3M9.5 16c1.5-2 3.5 1 5-1',
  dishwasher: 'M4 2h16v20H4zM4 7h16M15 4.5h2M8 11v7M8 14.5h8M12 11v7M16 11v7',
  cooling: 'M12 2v20M3.4 7l17.2 10M20.6 7 3.4 17M9 3.5l3 3 3-3M9 20.5l3-3 3 3',
  grid: 'M9 2h6l3 20M9 2 6 22M4 8h16M7.6 12 17 18M16.4 12 7 18',
  credit:
    'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M15 8.5c-1-1-5.5-1.3-5.5 1.2 0 2.6 5.3 1.8 5.3 4.6 0 2.6-4.8 2.2-5.8 1M12 6v12',
  pin: 'M12 22s7-7 7-12.5A7 7 0 0 0 5 9.5C5 15 12 22 12 22M14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
  upload: 'M12 16V3M6.5 8.5 12 3l5.5 5.5M3 15v6h18v-6',
  account: 'M16 7.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21c0-4 3.5-6 8-6s8 2 8 6',
  check: 'M4 12.5 9.5 18 20 6.5',
  next: 'm9 5 7 7-7 7',
} as const
export type IconName = keyof typeof paths

export default function Icon({ name }: { name: IconName }) {
  return (
    <svg aria-hidden="true" className="icon" viewBox="0 0 24 24">
      <path d={paths[name]} />
    </svg>
  )
}
