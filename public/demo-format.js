// Shared by the browser preview and the operator function. Never spread input into a member record.
export const cities =
  'Boston Cambridge Somerville Brookline Medford Malden Newton Quincy Belmont Arlington Everett Chelsea Watertown Waltham Revere Dedham Winchester Woburn Salem Lynn'.split(
    ' ',
  )
export const hours = ['Saturday morning', 'Sunday afternoon', 'Weekday evening', 'Flexible']
export const styles = ['Balanced', 'Firm', 'Flexible']
export const voices = ['Friendly', 'Direct', 'Collaborative']
export const conditions = ['Like new', 'Excellent', 'Good', 'Fair']
export const catalog = {
  espresso: [0, 'Home'],
  armchair: [2, 'Furniture'],
  chair: [3, 'Furniture'],
  camera: [5, 'Electronics'],
  film_camera: [6, 'Electronics'],
  headphones: [8, 'Electronics'],
  black_headphones: [9, 'Electronics'],
  bike: [10, 'Outdoors'],
  desk: [16, 'Furniture'],
  monstera: [19, 'Home'],
  plant: [20, 'Home'],
  record: [22, 'Music'],
  turntable: [23, 'Music'],
  vinyl_crate: [24, 'Music'],
  electric_guitar: [25, 'Music'],
  guitar_lesson: [27, 'Lessons'],
  running_shoes: [28, 'Clothing'],
  coffee_table: [32, 'Furniture'],
  hiking_lesson: [34, 'Lessons'],
  tent_pair: [35, 'Outdoors'],
  backpack: [36, 'Outdoors'],
  mugs: [38, 'Home'],
  flashlight: [40, 'Outdoors'],
  portrait_session: [41, 'Services'],
  photo_lesson: [42, 'Lessons'],
  color_consult: [43, 'Services'],
  poster_design: [44, 'Services'],
  watercolor_lesson: [45, 'Lessons'],
  skateboard: [46, 'Outdoors'],
  black_skateboard: [47, 'Outdoors'],
  tent: [51, 'Outdoors'],
  event_tent: [50, 'Outdoors'],
  laptop: [54, 'Electronics'],
  work_jacket: [56, 'Clothing'],
  denim_jacket: [57, 'Clothing'],
  baby_clothes: [100, 'Baby & kids', 'Clothes'],
  nursery_cart: [101, 'Baby & kids', 'Gear'],
  shape_sorter: [102, 'Baby & kids', 'Toys'],
  board_books: [110, 'Baby & kids', 'Books'],
  kids_bike: [114, 'Baby & kids', 'Gear'],
}
export const photoPath = (key) => 'photos/' + catalog[key][0] + '.jpg'
export const username = (batch, owner) => 'demo_' + batch + '_' + owner.user
export const maxSize = 220000
function check(ok, where, message) {
  if (!ok) throw new Error(where + ' — ' + message)
}
function fields(o, keys, path) {
  check(o && typeof o === 'object' && !Array.isArray(o), path, 'Expected an object.')
  const names = keys.split(' ')
  for (const k of Object.keys(o))
    check(names.includes(k), path, 'Remove unexpected field ' + k.slice(0, 36) + '.')
  for (const k of names) check(Object.hasOwn(o, k), path, 'Missing ' + k + '.')
}
function label(s, max, path) {
  check(
    typeof s === 'string' &&
      s.trim() === s &&
      s.length > 0 &&
      s.length <= max &&
      !/[<>@\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]|https?:|www\.|\b\d{3}[-. ]?\d{3}[-. ]?\d{4}\b/i.test(
        s,
      ),
    path,
    'Use 1–' + max + ' characters of plain text without contacts, links or surrounding spaces.',
  )
}
function amount(n, lo, hi, path) {
  check(
    Number.isInteger(n) && n >= lo && n <= hi,
    path,
    'Choose a whole number from ' + lo + ' to ' + hi + '.',
  )
}
function choice(v, values, path) {
  check(values.includes(v), path, 'Use ' + values.join(', ') + '.')
}
export function validate(data) {
  fields(data, 'batch owners', 'File')
  check(
    typeof data.batch === 'string' && /^[a-z][a-z0-9]{2,7}$/.test(data.batch),
    'batch',
    'Use 3–8 lowercase letters or digits, starting with a letter.',
  )
  check(
    Array.isArray(data.owners) && data.owners.length >= 1 && data.owners.length <= 30,
    'owners',
    'Include 1–30 people.',
  )
  const handles = new Set(),
    counts = { barterbot: 0, littleagain: 0 }
  data.owners.forEach((o, i) => {
    const path = 'Owner ' + (i + 1)
    fields(o, 'user name bio city radius hours style voice cash listings', path)
    check(
      typeof o.user === 'string' && /^[a-z][a-z0-9]{1,9}$/.test(o.user),
      path,
      'Use 2–10 lowercase letters or digits for user, starting with a letter.',
    )
    check(!handles.has(o.user), path, 'Duplicate username ' + o.user + '.')
    handles.add(o.user)
    label(o.name, 60, path + ' name')
    label(o.bio, 240, path + ' bio')
    choice(o.city, cities, path + ' city')
    choice(o.hours, hours, path + ' hours')
    choice(o.style, styles, path + ' style')
    choice(o.voice, voices, path + ' voice')
    amount(o.radius, 1, 50, path + ' radius')
    amount(o.cash, 0, 100, path + ' cash')
    check(
      Array.isArray(o.listings) && o.listings.length >= 1 && o.listings.length <= 5,
      path,
      'Include 1–5 listings.',
    )
    const seen = new Set()
    o.listings.forEach((p, j) => {
      const at = path + ', listing ' + (j + 1)
      fields(p, 'site item title details value minimum want condition size', at)
      choice(p.site, ['barterbot', 'littleagain'], at + ' site')
      check(
        typeof p.item === 'string' && Object.hasOwn(catalog, p.item),
        at,
        'Unknown item. Choose a photo code from the prompt.',
      )
      const [, cat, kind] = catalog[p.item]
      check(p.site !== 'littleagain' || kind, at, 'Little Again accepts only children’s items.')
      for (const [key, length] of Object.entries({ title: 70, details: 300, want: 100, size: 48 }))
        label(p[key], length, at + ' ' + key)
      check(!seen.has(p.title.toLowerCase()), at, 'Duplicate listing title.')
      seen.add(p.title.toLowerCase())
      amount(p.value, 1, 5000, at + ' value')
      amount(p.minimum, 0, p.value, at + ' minimum')
      choice(p.condition, ['Services', 'Lessons'].includes(cat) ? ['N/A'] : conditions, at + ' condition')
      check(!kind || p.size !== 'N/A', at, 'Include an age range or size.')
      counts[p.site]++
    })
  })
  return counts
}
export function profileFor(o, photos) {
  const mine = o.listings.map((p, i) => {
    const [, cat, kind] = catalog[p.item],
      skill = cat === 'Services' || cat === 'Lessons'
    return {
      id: crypto.randomUUID(),
      ...(p.site === 'littleagain' ? { site: 'littleagain' } : {}),
      owner: 0,
      cat,
      mode: 'Trade only',
      price: null,
      method: skill ? 'In person' : 'Local pickup',
      hidden: false,
      title: p.title,
      value: p.value,
      floor: p.minimum,
      want: p.want,
      photos: [photos[i]],
      desc: p.details,
      ...(skill
        ? { specialty: p.title, experience: 0, turnaround: 'By arrangement', revisions: 0, url: '' }
        : { condition: p.condition, brand: '', kind: kind || '', size: p.size === 'N/A' ? '' : p.size }),
    }
  })
  return {
    demo: true,
    reviewed: true,
    name: o.name,
    bio: o.bio,
    area: o.city + ', MA',
    hours: o.hours,
    radius: o.radius,
    portfolio: [],
    url: '',
    priority: 'Closest value',
    services: true,
    loops: false,
    wishes: [],
    mine,
    agent: {
      name: 'Pip',
      style: o.style,
      voice: o.voice,
      wishlist: [],
      cash: o.cash > 0,
      cap: o.cash,
      watch: false,
      away: false,
    },
  }
}
