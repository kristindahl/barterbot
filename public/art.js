const icons = {
  'Baby & kids': '<circle cx="12" cy="13" r="9"/><path d="M12 4q4 5-1 5m-3 4h.1m7.9 0h.1M9 16q3 3 6 0"/>',
  chat: '<path d="M20 14a5 5 0 0 1-5 5H9l-6 3V8q0-5 5-5h7q5 0 5 5Z"/><path d="M7 9h9m-9 4h6"/>',

  heart: '<path d="M12 21 3 12C-2 5 7 0 12 6 17 0 26 5 21 12Z"/>',
  pin: '<path d="M20 10q0 5-8 12Q4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.9"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.4"/><rect x="14" y="3" width="7" height="7" rx="1.4"/><rect x="3" y="14" width="7" height="7" rx="1.4"/><rect x="14" y="14" width="7" height="7" rx="1.4"/>',
  filter:
    '<path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/>',
  sort: '<path d="M8 20V4L4 8m12-4v16l4-4"/>',
  chart: '<path d="m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17"/>',
  Furniture:
    '<path d="M5 10V7q0-3 3-3h8q3 0 3 3v3M5 18v2m14-2v2M4 18q-2 0-2-2v-4a2.5 2.5 0 0 1 5 0v2h10v-2a2.5 2.5 0 0 1 5 0v4q0 2-2 2Z"/>',
  Electronics:
    '<rect x="4" y="4" width="16" height="12" rx="2"/><path d="m4 16-2 3q0 1 2 1h16q2 0 2-1l-2-3"/>',
  Clothing: '<path d="M8 3a4 4 0 0 0 8 0l6 3-2 6-3-1v10H7V11l-3 1-2-6Z"/>',
  Outdoors: '<path d="m2 20 8-16 8 16zm13-6 3-6 5 12h-6M7 10l3 2 3-2"/>',
  Home: '<path d="m2 11 10-9 10 9M5 9v12h5v-7h4v7h5V9"/>',
  Music:
    '<path d="M9 18V6l12-3v13M9 10l12-3"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="18" cy="16" rx="3" ry="2.5"/>',
  Services: '<path d="M12 3q1 9 9 10-8 1-9 9-1-8-9-9 8-1 9-10ZM4 3v5M2 5h5m12-3v5m-2-2h5"/>',
  Lessons: '<path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1Z M12 6v14"/>',
  camera: '<path d="M2 7h5l2-3h6l2 3h5v13H2Z"/><circle cx="12" cy="13" r="4"/>',

  map: '<circle cx="12" cy="5" r="3"/><circle cx="5" cy="18" r="3"/><circle cx="19" cy="18" r="3"/><path d="m10 8-4 7m8-7 4 7M8 18h8"/>',
  list: '<path d="M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  right: '<path d="M4 12h16m-7-7 7 7-7 7"/>',
  edit: '<path d="m4 16 13-13q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM14 6l4 4"/>',
  help: '<circle cx="12" cy="12" r="9.5"/><path d="M9.5 9a2.6 2.6 0 1 1 4 2.2Q12 12 12 14m0 3h.01"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5"/>',
  give: '<path d="M5 19 19 5M6 5h13v13"/>',
  want: '<path d="M19 5 5 19M18 19H5V6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  pulse: '<path d="M2 12h5l3-9 4 18 3-9h5"/>',
  check: '<path d="m4 13 5 5L20 6"/>',
  swap: '<path d="M3 8h17l-5-5m6 13H4l5 5"/>',
  focus:
    '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
}
export const icon = (id, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[id]}</svg>`
export const colors = [
  '#b29aff',
  '#ff936f',
  '#7fdad3',
  '#8bbdff',
  '#f8a7d2',
  '#ffd562',
  '#9bdf89',
  '#ffae66',
  '#bebfcd',
]
const accents = [
  '#8261db',
  '#e85943',
  '#329e9e',
  '#4d85e5',
  '#dc68a7',
  '#eda32d',
  '#62b354',
  '#ee7546',
  '#8389a5',
]
export function bot(id, hero = false) {
  const c = colors[id],
    d = accents[id],
    ink = '#202024',
    white = '#fffef4'
  const radius = [20, 26, 13, 18, 27, 14, 20, 12, 24][id]
  const eyes = [
    '<rect x="43" y="53" width="8" height="14" rx="4"/><rect x="77" y="53" width="8" height="14" rx="4"/><path d="M58 66q6 7 12 0" fill="none" stroke="' +
      white +
      '" stroke-width="3"/>',
    '<path d="M39 62q7-14 14 0m22 0q7-14 14 0" fill="none" stroke="' + white + '" stroke-width="4"/>',
    '<circle cx="48" cy="60" r="6"/><circle cx="80" cy="60" r="6"/>',
    '<rect x="43" y="53" width="8" height="15" rx="4"/><rect x="77" y="53" width="8" height="15" rx="4"/>',
    '<path d="M48 67l-8-8a5 5 0 0 1 8-6 5 5 0 0 1 8 6zm32 0-8-8a5 5 0 0 1 8-6 5 5 0 0 1 8 6z" fill="#ffadd0"/>',
    '<path d="M38 60h16m20 0h16" stroke="' + white + '" stroke-width="5"/>',
    '<ellipse cx="48" cy="60" rx="5" ry="8"/><path d="m76 55 10 6-10 4" fill="none" stroke="' +
      white +
      '" stroke-width="4"/>',
    '<path d="M40 55q8 12 16 0m16 0q8 12 16 0" stroke="' +
      white +
      '" fill="none" stroke-width="4"/><path d="M59 67q5 5 10 0" stroke="' +
      white +
      '" fill="none" stroke-width="3"/>',
    '<circle cx="64" cy="60" r="14"/><circle cx="64" cy="60" r="8" fill="#222"/><circle cx="67" cy="57" r="3"/>',
  ][id]
  const aerial = [
    '<path d="M64 32V13"/><circle cx="64" cy="11" r="7" fill="#ffdd48"/>',
    '<path d="m46 34-9-18m45 18 9-18"/><circle cx="36" cy="14" r="6"/><circle cx="92" cy="14" r="6"/>',
    '<path d="M64 33V15"/><path d="M64 21Q43 24 44 7q18 0 20 14Q66 3 84 5q0 17-20 16" fill="#9bdf89"/>',
    '<path d="m66 33 13-20"/><circle cx="80" cy="12" r="7"/>',
    '<path d="M64 32V18"/><path d="M64 23 52 12q-4-14 12-6Q80-2 76 12Z"/>',
    '<rect x="51" y="12" width="26" height="22" rx="8"/><path d="M47 26h34" stroke-width="6"/>',
    '<path d="M64 32V16"/><ellipse cx="64" cy="13" rx="14" ry="6"/>',
    '<path d="M64 31V14"/><circle cx="64" cy="11" r="7"/>',
    '<path d="M41 33 31 12M87 33l10-21" stroke-width="5"/>',
  ][id]
  return `<svg class="bot" viewBox="0 0 128 ${hero ? 128 : 102}" aria-hidden="true" stroke="${ink}" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round" fill="${c}">
 ${hero ? '<path d="M53 86h22v21H53z" fill="#77717d"/><path d="M24 121q0-24 25-24h30q25 0 25 24Z"/><path d="M40 108v13m48-13v13"/><rect x="53" y="105" width="22" height="9" rx="4" fill="#28262f"/><circle cx="60" cy="109.5" r="2" fill="#ffdd48" stroke="none"/>' : ''}
 ${aerial}
 <rect x="5" y="46" width="118" height="29" rx="9" fill="${d}"/>
 <rect x="15" y="26" width="98" height="65" rx="${radius}" fill="${d}"/>
 <rect x="17" y="28" width="94" height="56" rx="${radius - 2}" stroke="none"/>
 <path d="M30 39q3-5 12-5h9" stroke="#fff" stroke-opacity=".67" fill="none" stroke-width="4"/>
 <rect x="26" y="41" width="76" height="37" rx="${radius * 0.75}" fill="${ink}" stroke="none"/>
 <g stroke="none" fill="${white}">${eyes}</g>
 ${[0, 1, 4, 6].includes(id) ? '<path d="M38 68h5m42 0h5" stroke="#ff9893" stroke-width="4"/>' : ''}
 ${id === 7 ? '<path d="M9 53Q7 18 41 18h46q34 0 32 35" stroke-width="6" fill="none"/>' : ''}
 </svg>`
}
