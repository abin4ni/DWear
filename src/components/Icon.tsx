const paths = {
  down: 'm6 9 6 6 6-6',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  edit: 'M4 16 16 4l4 4L8 20l-5 1z M13 7l4 4',
  search: 'M20.7 20.7 16 16 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
  menu: 'M2 5h20 M2 12h20 M2 19h20',
  close: 'M5 5l14 14 M19 5 5 19',
  left: 'm14.5 5-7 7 7 7',
  right: 'm9.5 5 7 7-7 7',
  add: 'M12 4v16 M4 12h16',
  random: 'M2 6h3c6 0 8 12 14 12h3m-3-3 3 3-3 3 M2 18h3c2 0 3.5-1.6 5-3.5 M14 9.5C15.5 7.4 17 6 19 6h3m-3-3 3 3-3 3',
  heart: 'M12 21 3.5 12.2C-1.7 6.4 5.9-1 12 5.6 18.1-1 25.7 6.4 20.5 12.2Z',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3 M5 10h14v11H5z M12 14v3',
  unlock: 'M7 10V7a5 5 0 0 1 10 0 M5 10h14v11H5z M12 14v3',
  cloud: 'M6 19a5 5 0 0 1-.5-10 7 7 0 0 1 13.4 2 4 4 0 0 1-.9 8Z',
}
export function Icon({ name, size = 22, filled = false }: { name: keyof typeof paths; size?: number; filled?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
}
export function RandomButton({ onClick, disabled, label }: { onClick: () => void; disabled?: boolean; label: string }) {
  return <button className="random" onClick={onClick} disabled={disabled} aria-label={label}><Icon name="random" size={20} />Random</button>
}
