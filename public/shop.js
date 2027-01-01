import { miles, places } from './matching.js'
// Little Again's catalog. Search and filters work on the current inventory only.
const paths = {
  Bell: 'M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21q2 2 4 0',
  Search: 'M16.5 16.5 21 21 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
  Place: 'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0 M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  Arrow: 'M4 12h16m-6-6 6 6-6 6',
  Swap: 'M3 8h17l-4-4m5 12H4l4 4',
  Sort: 'M8 20V4L4 8m12-4v16l4-4',
  All: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  Clothes: 'M8 3 2 6l2 6 3-1v10h10V11l3 1 2-6-6-3q-4 6-8 0Z',
  Toys: 'M6 6C2 1-2 8 4 10Q0 21 12 21t8-11c6-2 2-9-2-4Q12 3 6 6Z M9 11v1m6-1v1m-4 3h2l-1 1Z M8 17q3-6 8 0',
  Gear: 'M2 4h2l3 10q1 2 4 2h5q4 0 5-6H6m7 0V3q7 0 8 7 M11 20a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0m8 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  Books: 'M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1ZM12 6v14',
  Save: 'M6 3h12v18l-6-4-6 4z',
  Down: 'M7 10l5 5 5-5',
}
const icon = (name) =>
  `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`
const duck = `<svg class="duck" viewBox="0 0 77 58" aria-hidden="true"><g stroke="#152f65" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
 <path d="M21 15 6 18q4 6 15 5" fill="#f56639"/>
 <path d="M18 20C13 1 42-1 42 17c0 4-2 6-4 8Q54 29 65 16q5 26-22 27H32Q12 39 22 27Z" fill="#ffd54e"/>
 <path d="M34 32q10-11 20-3-9 11-20 3" fill="#f49d25"/>
 <path d="M17 43h45M18 41Q9 40 2 48" fill="none"/>
 <circle cx="29" cy="49" r="6" fill="#f16443"/><circle cx="53" cy="49" r="6" fill="#f16443"/>
 <path d="M29 49h0m24 0h0M25 16v1"/></g></svg>`
export const logo = `<a class="logo" href="./" aria-label="Little Again home">${duck}<span>little again</span></a>`
const swap = `<svg class="sketch" viewBox="0 0 217 90" aria-hidden="true">
 <g fill="none" stroke="#203971" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.2">
 <g transform="rotate(-12 42 42)"><path fill="#f78d73" d="M28 15Q41 20 52 15L66 22 79 49 67 56 57 39 59 70Q40 74 21 70L23 39 12 56 1 48 14 22Z"/>
 <path fill="#fff6dc" d="M28 15Q39 35 52 15L50 10Q39 14 30 10ZM21 65Q40 69 59 65L59 71Q38 75 21 71ZM3 45 15 52 12 57 0 50ZM65 52 77 45 80 50 68 57Z"/>
 <path fill="#fff6dc" d="M40 40C29 28 24 46 40 52 57 45 49 28 40 40Z"/>
 <path d="M14 22q9 4 9 17M66 22q-9 4-9 17M31 68v3m6-3v3m6-3v3m6-4v3"/></g>
 <path d="M83 28q21-16 44 0m-2-10 3 11-11 2m11 25Q108 74 84 58m3 10-4-11 10-3"/>
 <g transform="rotate(6 174 44)"><path fill="#ffd157" d="m138 49 29-3 5 29-30 4Z"/><path fill="#fff7dd" d="m173 45 28-5 5 29-29 5Z"/>
 <path fill="#90b9f4" d="m153 14 30-2 2 29-30 2Z"/>
 <path stroke-width="3" d="m163 36 5-16 9 15m-11-5 8-1M149 55l2 17q18-3 5-10 7-8-7-7Zm46-5q-12-3-11 8t13 4"/>
 <path d="m197 11-4 9m15-1-8 6m4 6 9-1"/></g></g></svg>`
// Browsing is independent of the owner's public location and negotiation preferences.
let region = null
let index
const normalize = (s) =>
  s
    .toLowerCase()
    .replace(/[, .-]+/g, ' ')
    .trim()
const centerName = () => region?.name || 'My location'

function chooseRegion({ show, esc, u, items, apply }) {
  index ??= new Map(Object.keys(places).map((k) => [normalize(k), k]))
  let coords = region?.coords
  const town = region ? region.name : u?.area
  show(
    'Search area',
    `<form id="region">
    <label>US city and state or ZIP code
      <input name="area" list="towns" maxlength="100" autocomplete="off" placeholder="Boston, MA or 02108" value="${esc(town)}">
    </label><datalist id="towns"></datalist>
    <button id="locate" type="button" class="plain">${icon('Place')} Use my location</button>
    <div role="status" id="geo-status"></div>
    <label>Distance in miles<input name="radius" type="number" inputmode="numeric" min="1" max="500" value="${region?.radius ?? u?.searchRadius ?? u?.radius ?? 25}" required></label>
    <p>${u ? 'We remember your search distance on both sites. Your home area and agent settings stay the same.' : 'This search stays in this tab. Distances are approximate.'}</p>
    <div class="actions"><button class="solid">Show nearby</button><button id="nationwide" class="plain" type="button">Search nationwide</button></div>
  </form>`,
  )
  const form = document.querySelector('#region')
  const { area, radius } = form.elements
  const status = form.querySelector('#geo-status')
  const locate = form.querySelector('#locate')
  const nearby = form.querySelector('.solid')
  const suggestions = form.querySelector('#towns')
  const popular = [...new Set(items.map((p) => p.area))].sort().slice(0, 12)
  function suggest() {
    const query = normalize(area.value)
    const names = []
    if (query.length >= 2) {
      for (const [key, name] of index) {
        if (key.startsWith(query)) names.push(name)
        if (names.length === 15) break
      }
    }
    suggestions.innerHTML = (query ? names : popular)
      .map((name) => `<option value="${esc(name)}"></option>`)
      .join('')
  }
  function useDevice(point) {
    coords = point
    area.value = ''
    area.placeholder = 'My location'
    status.textContent = 'Using your device location. Type a city or ZIP to switch.'
    suggestions.replaceChildren()
  }
  if (coords) useDevice(coords)
  else suggest()
  let attempt = 0
  area.oninput = () => {
    ++attempt
    locate.disabled = nearby.disabled = false
    coords = null
    area.placeholder = 'Boston, MA or 02108'
    area.setCustomValidity('')
    status.textContent = ''
    suggest()
  }
  locate.onclick = () => {
    const id = ++attempt
    area.setCustomValidity('')
    locate.disabled = nearby.disabled = true
    status.textContent = 'Waiting for location permission…'
    function finish(position) {
      if (id !== attempt || !form.isConnected || !form.closest('dialog').open) return
      locate.disabled = nearby.disabled = false
      if (position) useDevice([position.coords.latitude, position.coords.longitude])
      else status.textContent = 'Location unavailable. Enter a city and state or ZIP code.'
    }
    if (!navigator.geolocation) return finish()
    navigator.geolocation.getCurrentPosition(finish, () => finish(), { timeout: 10000 })
  }
  form.querySelector('#nationwide').onclick = () => apply(null)
  form.onsubmit = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (nearby.disabled) return
    const name = coords ? '' : index.get(normalize(area.value))
    if (!coords && !name) {
      area.setCustomValidity('Select a US city and state or enter a five-digit ZIP code.')
      area.reportValidity()
      return
    }
    apply({ name, coords, radius: radius.valueAsNumber })
  }
}

let phrase = '',
  sort = '',
  savedOnly = false,
  previousMember,
  home,
  previous
let guestSaved = new Set()
let hideDemo = false
try {
  hideDemo = sessionStorage.getItem('little-hide-demo') === 'yes'
} catch {}
const isDemo = (item) => item.demo || item.sample
try {
  guestSaved = new Set(JSON.parse(localStorage.getItem('little-saved') || '[]'))
} catch {}
const remember = () => {
  try {
    localStorage.setItem('little-saved', JSON.stringify([...guestSaved]))
  } catch {}
}
export function storefront({
  items,
  remote,
  u,
  ownerPage,
  brief = '',
  page,
  counts,
  memberId,
  saveRadius,
  saveBookmarks,
  handle,
  esc,
  btn,
  show,
  category,
  kinds,
}) {
  const saved = u ? new Set(u.wishes) : guestSaved
  if (memberId !== previousMember) {
    phrase = ''
    savedOnly = false
  }
  if (memberId !== previousMember || home !== u?.area) {
    previousMember = memberId
    home = u?.area
    region = home && Object.hasOwn(places, home) ? { name: home, radius: u.searchRadius ?? u.radius } : null
    sort = region ? 'near' : ''
  }
  if (previous !== remote) {
    phrase = ''
    sort = region ? 'near' : ''
    savedOnly = false
    previous = remote
  }
  const q = (s) => document.querySelector(s)
  const canHide = !u?.demo && items.some(isDemo)
  q('header').innerHTML =
    `${logo}<aside>${swap}<div><strong>${remote ? 'You’re browsing BarterBot' : 'Looking for something else?'}</strong>
 ${remote ? btn('disconnect', 'Disconnect', 'cross') : btn('consent', 'Explore BarterBot ' + icon('Arrow'), 'cross')}</div></aside><nav>${btn('about', 'How it works', 'plain')}${u ? '<button type="button" class="shop-bell" data-do="notices" aria-label="Notifications" title="Notifications">' + icon('Bell') + '<b></b></button>' : ''}${btn(u ? 'account' : 'login', u ? 'My account' : 'Sign in', 'plain')}${btn('post', '+ List an item')}</nav>`
  if (u) {
    const links = [
      ['back', 'Browse'],
      ['mine', 'My listings'],
      ['agent', 'My agent'],
      ['negotiations', 'Negotiations'],
      ['trades', 'Trades'],
      ['inbox', 'Messages'],
    ]
    const tabs = links
      .map(([id, label]) => btn(id, label + (counts[id] ? ` <strong>${counts[id]}</strong>` : ''), 'plain'))
      .join('')
    q('header').insertAdjacentHTML(
      'beforeend',
      `<nav aria-label="Marketplace" class="member-nav">${tabs}</nav>`,
    )
    q('.member-nav [data-do=' + (page || 'back') + ']').setAttribute('aria-current', 'page')
  }
  q('footer').innerHTML =
    `${logo}<nav><a href="https://barterbot-market.vercel.app" rel="noreferrer">BarterBot ↗</a><a href="agent-manifest.json">Agent manifest</a><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a><a href="credits.html">Credits</a></nav>`
  if (ownerPage) {
    q('main').innerHTML = ownerPage
    return
  }
  q('main').innerHTML =
    `<section class="catalogbar"><div id="filters"></div><button id="saved" aria-pressed="${savedOnly}" title="${u ? 'Items saved to your account' : 'Items saved on this device'}">${icon('Save')}Saved</button></section>
 <div class="search" role="search">
 <label>${icon('Search')}<input type="search" aria-label="Search listings" placeholder="Search items" value="${esc(phrase)}" maxlength="90"></label>
 <button type="button" id="location" aria-haspopup="dialog">${icon('Place')}<span></span><span class="distance"></span>${icon('Down')}</button>
 </div>
 ${brief}<div id="saved-note" hidden></div>
 <section id="shop"><div class="heading"><h1>${remote ? 'On BarterBot' : 'Up for swap'} <span id="total"></span></h1>
 ${canHide ? '<label class="demo-filter"><input type="checkbox" name="hideDemo" aria-controls="cards"> Hide demo listings</label>' : ''}
 <div class="options">
 <label>${icon('Sort')}<select aria-label="Sort listings" id="order"><option value="">Sort by</option><option value="near">Nearest first</option><option value="lo">Value ↑</option><option value="hi">Value ↓</option><option value="az">Name A–Z</option></select>${icon('Down')}</label></div></div>
 <p class="demo-guide" hidden>Listings marked <b>Demo</b> are for practice. <a href="#how">See how agents trade across both sites →</a></p><div id="cards"></div></section>`
  q('#order').value = sort
  const input = q('.search input')
  const demoFilter = q('.demo-filter input')
  function setHidden(value) {
    hideDemo = value
    if (demoFilter) demoFilter.checked = value
    try {
      sessionStorage.setItem('little-hide-demo', value ? 'yes' : 'no')
    } catch {}
    grid()
  }
  if (demoFilter) {
    demoFilter.checked = hideDemo
    demoFilter.onchange = () => setHidden(demoFilter.checked)
  }
  const locationButton = q('#location')
  const apply = (value) => {
    region = value
    if (!region && sort === 'near') sort = ''
    if (region && !sort) sort = 'near'
    q('#order').value = sort
    q('dialog').close()
    grid()
    locationButton.focus({ preventScroll: true })
  }
  locationButton.onclick = () =>
    chooseRegion({
      show,
      esc,
      u,
      items: canHide && hideDemo ? items.filter((p) => !isDemo(p)) : items,
      apply: (value) => {
        if (!u || !value || value.radius === (u.searchRadius ?? u.radius)) return apply(value)
        return handle(async () => {
          const form = q('#region')
          form.inert = true
          try {
            await saveRadius(value.radius)
            if (form.isConnected) apply(value)
          } finally {
            form.inert = false
          }
        })
      },
    })
  function grid() {
    const area = region ? centerName() : 'Nationwide'
    const distance = region ? ' · ' + region.radius + ' mi' : ''
    locationButton.querySelector('span').textContent = area
    locationButton.querySelector('.distance').textContent = distance
    locationButton.setAttribute('aria-label', 'Search area, ' + area + distance)
    locationButton.title = 'Change search area (' + area + distance + ')'
    q('#order [value="near"]').disabled = !region
    const distances = new Map()
    if (region)
      for (const p of items) {
        if (Object.hasOwn(places, p.area)) distances.set(p, miles(region.coords || region.name, p.area))
      }
    const words = phrase.trim().toLowerCase().split(/\s+/)
    const matches = items.filter(
      (p) =>
        (category === 'All' || p.kind === category) &&
        (!region || distances.get(p) <= region.radius) &&
        (!savedOnly || saved.has(p.id)) &&
        words.every((w) =>
          [p.title, p.size, p.kind, p.area, p.want, p.desc].join(' ').toLowerCase().includes(w),
        ),
    )
    const results = canHide && hideDemo ? matches.filter((p) => !isDemo(p)) : matches
    if (sort)
      results.sort((a, b) =>
        sort === 'near'
          ? distances.get(a) - distances.get(b)
          : sort === 'az'
            ? a.title.localeCompare(b.title)
            : (sort === 'lo' ? 1 : -1) * (a.value - b.value),
      )
    q('.demo-guide').hidden = !!u || !results.some(isDemo)
    q('#total').textContent = results.length
    q('#filters').innerHTML = ['All', ...kinds]
      .map(
        (k) =>
          `<button type="button" aria-pressed="${k === category}" data-do="filter:${k}">${icon(k)}${k === 'All' ? 'All items' : k}</button>`,
      )
      .join('')
    q('#saved').setAttribute('aria-pressed', savedOnly)
    const note = q('#saved-note')
    note.hidden = !savedOnly
    note.textContent = u
      ? 'Saved to your account across devices. Showing this catalog with your current filters.'
      : 'Guest bookmarks stay on this device.'
    const imports = u ? items.filter((p) => guestSaved.has(p.id) && !saved.has(p.id)).map((p) => p.id) : []
    if (imports.length) {
      const add = document.createElement('button')
      add.type = 'button'
      add.className = 'plain'
      add.textContent =
        'Copy ' + imports.length + ' guest bookmark' + (imports.length === 1 ? '' : 's') + ' from this device'
      add.onclick = () =>
        handle(async () => {
          await saveBookmarks([...saved, ...imports])
          imports.forEach((id) => saved.add(id))
          grid()
        })
      note.append(add)
    }
    if (!results.length && matches.length) {
      const onlyDemos =
        items.every(isDemo) && !savedOnly && !remote && !phrase.trim() && category === 'All' && !region
      q('#cards').innerHTML =
        `<div class="empty"><h2>${onlyDemos ? 'No member listings yet' : 'Only demo listings match'}</h2>
        <p>${onlyDemos ? 'Be the first to list something your family has outgrown.' : 'Demo listings are hidden in this tab.'}</p>
        ${onlyDemos ? btn('post', 'List an item') : ''} <button class="line" id="show-demos">Show demo listings</button></div>`
      return
    }
    q('#cards').innerHTML =
      results
        .map(
          (
            p,
          ) => `<div class="lot"><button class="card" data-do="item:${esc(p.id)}"><div><img alt="" src="${esc(p.photos[0])}">${p.demo ? '<small>Demo</small>' : ''}</div>
  <span class="place">${esc(p.area)}${region ? ' · ' + distances.get(p).toFixed(1) + ' mi' : ''}${p.size ? ' &nbsp;·&nbsp; ' + esc(p.size) : ''}</span>
  <b>${esc(p.title)}</b><span class="value"><strong>$${p.value}</strong> trade value</span>
  <p>${icon('Swap')}${p.want === 'Open to offers' ? 'Open to offers' : 'Wants ' + esc(p.want)}</p></button>
  <button class="bookmark" aria-label="Save ${esc(p.title)} ${u ? 'to your account' : 'on this device'}" data-save="${esc(p.id)}" aria-pressed="${saved.has(p.id)}">${icon('Save')}</button></div>`,
        )
        .join('') ||
      `<div class="empty"><h2>${savedOnly ? 'No saved items here' : 'No matching items'}</h2><p>${savedOnly ? (u ? 'Bookmark a listing to save it to your account, or try a wider search.' : 'Use the bookmark on a listing to keep it on this device.') : region ? 'Try a larger radius or search nationwide.' : 'Try a broader search.'}</p>${region ? '<button class="line" id="widen">Search nationwide</button> ' : ''}<button class="line" id="reset">Show all items</button></div>`
  }
  q('#filters').onclick = (e) => {
    const b = e.target.closest('button')
    if (!b) return
    e.stopPropagation()
    category = b.dataset.do.slice(7)
    grid()
    q('#filters [aria-pressed=true]').focus({ preventScroll: true })
  }
  q('#saved').onclick = () => {
    savedOnly = !savedOnly
    grid()
  }
  q('#cards').onclick = (e) => {
    if (e.target.id === 'show-demos') {
      setHidden(false)
      demoFilter.focus({ preventScroll: true })
      return
    }
    const b = e.target.closest('[data-save]')
    if (b) {
      const id = b.dataset.save
      return handle(async () => {
        const next = new Set(saved)
        next.has(id) ? next.delete(id) : next.add(id)
        if (u) await saveBookmarks([...next])
        saved.has(id) ? saved.delete(id) : saved.add(id)
        if (!u) remember()
        if (savedOnly) grid()
        else b.setAttribute('aria-pressed', saved.has(id))
      })
    }
    if (e.target.id === 'widen') return apply(null)
    if (e.target.id === 'reset') {
      category = 'All'
      savedOnly = false
      region = null
      phrase = sort = input.value = q('#order').value = ''
      if (demoFilter) setHidden(false)
      else grid()
    }
  }
  q('#order').onchange = (e) => {
    sort = e.target.value
    grid()
  }
  input.oninput = () => {
    phrase = input.value
    grid()
  }
  grid()
}
