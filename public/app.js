import { manageWish, personal } from './wishlist.js'
import { flip, flipButton } from './learning.js'
import { safetyAction, warning, checkListing, publishNote } from './safety.js'
import { showImporter } from './demo-access.js'
import {
  recap,
  whyItem,
  matchNote,
  scopeOf,
  permissionOff,
  resultOf,
  swapItems,
  restoreFilter,
  conversation,
  searchNotes,
  insightLink,
  insights,
  historyRow,
  filterHistory,
  quickForm,
  quickPatch,
  hideSetup,
  welcome,
  alertFor,
  awayNote,
  awayHelp,
  scopeHelp,
} from './review.js'
import { lessons, forget, teach } from './learning.js'
import { reputationPanel, byline } from './reputation.js'
import { testBoundaries } from './audit.js'
import { social, providers, socialError } from './social.js'
import { icon as i, bot, colors } from './art.js'
import { request, checkTrade, create, roomURL, login, clearSession } from './exchange.js'
import {
  windows,
  places,
  miles,
  categories,
  service,
  eligible,
  styles,
  voices,
  preferenceFor,
  defaultsForAgent,
  wishMatch,
  affinity,
  ratingBoost,
  feedbackPenalty,
  skipSuggestion,
} from './matching.js'
import {
  negotiate,
  trace,
  router,
  customRouter,
  modelNotice,
  setRouter,
  inspect,
  referenceURL,
} from './agents.js'
import {
  user as u,
  store,
  market,
  hits,
  signed,
  handle,
  identity,
  updateProfile,
  uploadPhotos,
  photo,
} from './store.js'
const $ = (s) => document.querySelector(s),
  main = $('main'),
  dlg = $('dialog')
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const b = (cmd, label, cls = '', title = '') =>
  `<button type="button" data-do="${cmd}" class="${cls}" ${title ? 'aria-label="' + esc(title) + '" title="' + esc(title) + '"' : ''}>${label}</button>`
const money = (v) => '$' + Number(v).toLocaleString('en-US')
const src = (n) => (typeof n === 'number' ? 'photos/' + n + '.jpg' : n)
const img = (n, alt = '', cls = '') =>
  `<img loading="lazy" class="${cls}" src="${esc(src(n))}" alt="${esc(alt)}">`
const avatar = (owner) => {
  if (owner === 0 && signed) return face(u.avatar, u.name)
  if (typeof owner === 'string') {
    const seller = market.find((p) => p.owner === owner)
    if (seller) return face(seller.avatar, seller.name)
  }
  const id = typeof owner === 'string' ? (parseInt(owner.slice(0, 6), 16) % 8) + 1 : owner
  return `<span class="avatar" style="background:${colors[id]}45">${bot(id)}</span>`
}
const person = (p) => (p.owner ? p.name : u.name)
const first = (p) => (p.owner ? p.name.split(' ')[0] : 'You')

// The shared inventory is needed for saves and cross-site trade history.
const ownListings = () => u.mine.filter((p) => !p.site)
const all = () => [...market, ...u.mine]
const get = (id) => all().find((p) => p.id === id)
u.threads ??= []
const closed = () =>
  u.trades
    .filter((t) => ['Accepted', 'Awaiting approval', 'Reserved', 'On hold', 'Completed'].includes(t.status))
    .flatMap((t) => t.ids)
const available = (p) => !!p && !closed().includes(p.id) && !p.hidden
let center = null,
  pendingTarget = null
// A temporary search center (city or device coordinates) never changes the owner's trading area.
const origin = () => center || u.area
u.searchRadius ??= u.radius
const searchLabel = () =>
  filters.nationwide
    ? 'Nationwide'
    : (Array.isArray(center) ? 'Near me' : origin()) + ' · ' + u.searchRadius + ' mi'
const distance = (p) => (p.owner ? miles(origin(), p.area) : 0)
const area = (p) =>
  p.method === 'Remote'
    ? 'Remote'
    : p.owner
      ? !signed && filters.nationwide
        ? p.area
        : p.area + ' · ' + distance(p).toFixed(1) + ' mi'
      : u.area
const defaults = () => ({
  q: '',
  cat: 'All',
  min: 0,
  max: 0,
  condition: 'Any',
  sort: 'Recommended',
  map: false,
  local: false,
  nationwide: !signed,
})
let filters = defaults(),
  page = 'home',
  active = '',
  timer,
  files = [],
  photos = [],
  editing,
  run = 0,
  busy = false
const tabs = {
  home: 'Explore',
  agent: 'My agent',
  mine: 'My listings',
  talk: 'Negotiations',
  trades: 'My trades',
  inbox: 'Messages',
  how: 'How it works',
}
async function save() {
  try {
    await store(u)
    return true
  } catch (e) {
    const err = $('dialog[open] [role=alert]')
    if (err) err.textContent = e.message
    else toast(e.message)
    return false
  }
}
function toast(t) {
  $('#toast').textContent = t
  clearTimeout(timer)
  timer = setTimeout(() => ($('#toast').textContent = ''), 3500)
}
function modal(title, html, cls = '') {
  dlg.className = cls
  dlg.innerHTML = `<div class="between dialogTitle"><h2>${title}</h2>${b('close', i('close', 22), 'round', 'Close')}</div>${html}`
  dlg.setAttribute('aria-label', title)
  if (!dlg.open) dlg.showModal()
  dlg.scrollTop = 0
}
const opts = (items, sel) =>
  items.map((t) => `<option ${sel === t ? 'selected' : ''}>${esc(t)}</option>`).join('')
const select = (key, title, items, v) =>
  `<label>${title}<select name="${key}">${opts(items, v)}</select></label>`
const field = (key, title, v = '', attrs = '') =>
  `<label>${title}<input name="${key}" value="${esc(v)}" ${attrs}></label>`
const check = (key, title, v) =>
  `<label class="check"><input type="checkbox" name="${key}" ${v ? 'checked' : ''}>${title}</label>`
const submit = (label) => `<div role="alert"></div><button class="primary wide">${label}</button>`
const pair = (...items) => '<div class="pair">' + items.join('') + '</div>'
const text = (key, title, v = '') =>
  `<label>${title}<textarea name="${key}" maxlength="1500" required>${esc(v)}</textarea></label>`
const external = (url) =>
  url && /^https?:\/\//i.test(url)
    ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">View portfolio ↗</a>`
    : ''
let activity = [],
  loadedAlerts = false,
  checkingAlerts = false
const bell =
  '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8"><path d="M6 10a6 6 0 0 1 12 0c0 5 2 5 2 7H4c0-2 2-2 2-7ZM10 20a2 2 0 0 0 4 0"/></svg>'
const alertIcon = () => bell + (activity.length ? '<b>' + Math.min(99, activity.length) + '</b>' : '')
function notifications() {
  modal(
    'Notifications',
    '<div class="notices">' +
      (activity
        .map((e) => alertFor(e, u.sessions, myAgent()))
        .map((e) =>
          b(
            (e.wish ? 'wish-board:' : e.away ? 'away:' : 'room:') + e.key,
            '<strong>' + esc(e.kind) + '</strong><span>' + esc(e.title) + '</span>' + i('right', 18),
            'notice',
          ),
        )
        .join('') || '<p>You’re caught up. New offers and messages will appear here.</p>') +
      '</div><small>Checked while this page is open. Open a conversation or proposal to mark it read.</small>' +
      pair(b('trades', 'All trades', 'outline'), b('inbox', 'Messages', 'outline')),
  )
}
async function checkAlerts(manual = false) {
  if (!signed || (document.hidden && !manual)) return
  // Opening the bell should work even while sign-in or a poll is fetching activity.
  const open = () => dlg.open && dlg.getAttribute('aria-label') === 'Notifications'
  if (manual) modal('Notifications', '<p role="status">Checking for updates…</p>')
  if (checkingAlerts) return
  checkingAlerts = true
  try {
    const next = await request({ action: 'activity', wishlist: true })
    const fresh = next.filter((x) => !activity.some((e) => x.key === e.key && x.version === e.version))
    if (loadedAlerts && fresh.length && !manual) toast(fresh[0].kind + ' · ' + fresh[0].title)
    if (!busy && (fresh.some((e) => e.away) || (manual && next.some((e) => e.away))))
      await Promise.all([loadHistory(), refreshMarket()])
    activity = next
    loadedAlerts = true
    const el = $('[data-do="notices"]')
    if (el) {
      el.innerHTML = alertIcon()
      el.setAttribute('aria-label', 'Notifications, ' + next.length + ' unread')
    }
    document.title = (next.length ? '(' + next.length + ') ' : '') + 'BarterBot — Local marketplace'
    if (open()) notifications()
  } catch (e) {
    if (open())
      modal(
        'Notifications',
        '<p role="alert">' + esc(e.message) + '</p>' + b('notices', 'Try again', 'outline'),
      )
  } finally {
    checkingAlerts = false
  }
}
const areaNames = Object.keys(places)
const normalizeArea = (s) =>
  s
    .toLowerCase()
    .replace(/[, .-]+/g, ' ')
    .trim()
const nameIndex = new Map(areaNames.map((k) => [normalizeArea(k), k]))
const areaField = (browse = false) =>
  field(
    'area',
    'US city and state, or ZIP code',
    browse && typeof center === 'string' ? center : u.area,
    'list="suggestions" autocomplete="off" required maxlength="100" placeholder="Chicago, IL or 60601"',
  ) +
  '<datalist id="suggestions"></datalist>' +
  (browse
    ? ''
    : '<small>This is your public trading area on both sites. Choose a city or ZIP you’re comfortable sharing.</small>')
document.addEventListener('input', (e) => {
  const el = e.target
  if (el.name !== 'area') return
  if (el.form?.id === 'area') updateRange(el.form, false)
  geo = null
  const q = normalizeArea(el.value),
    list = []
  if (q.length >= 2)
    for (const [k, v] of nameIndex) {
      if (k.startsWith(q)) list.push(v)
      if (list.length === 15) break
    }
  $('#suggestions').innerHTML = list.map((k) => '<option value="' + esc(k) + '"></option>').join('')
})
function header() {
  const compact = signed && matchMedia('(max-width: 800px)').matches
  const short = { how: 'How it works', mine: 'Listings', trades: 'Trades', talk: 'Negotiations' }

  $('nav').innerHTML = Object.entries(tabs)
    .filter(([k]) => signed || ['home', 'how'].includes(k))
    .map(([k, t]) => b(k, (compact && short[k]) || t, page === k ? 'selected' : ''))
    .join('')
  $('#tools').innerHTML = !signed
    ? b('login', 'Sign in', 'entry') + b('register', 'Join BarterBot', 'primary join')
    : b('notices', alertIcon(), 'bell', 'Notifications, ' + activity.length + ' unread') +
      b('inbox', i('chat', 21), 'mobile-chat', 'Messages') +
      b('saved', i('heart', 22), page === 'saved' ? 'hearted' : '', 'Saved listings') +
      b('new', i('plus', 19) + '<span>Create listing</span>', 'primary', 'Create listing') +
      b(
        'account',
        face(u.avatar, identity?.draft?.name || u.name) + i('down', 15),
        'account',
        'My agent and profile',
      )
}
matchMedia('(max-width: 800px)').addEventListener('change', header)
function hero() {
  return `<section class="hero"><img src="hero.svg" alt=""><div><h1>Find your next trade</h1>
 <form id="search">${i('search', 22)}<input type="search" aria-label="Search listings" name="q" placeholder="Search items, skills & services" value="${esc(filters.q)}">${b('location', i('pin', 19) + '<span>' + esc(searchLabel()) + '</span>' + i('down', 15), 'location', 'Location and radius, ' + searchLabel())}<button class="go" aria-label="Search">${i('right', 23)}</button></form></div></section>
 <div class="categories">${['All', ...categories].map((c) => b('cat:' + c, c === 'All' ? 'All listings' : c, c === filters.cat ? 'chip on' : 'chip')).join('')}</div>`
}
let hideDemo = sessionStorage.getItem('bb-hide-demo') === 'yes'
function visible(f = filters) {
  return [...market, ...ownListings().map((p) => ({ ...p, area: u.area }))]
    .filter(
      (p) =>
        available(p) &&
        !(hideDemo && (p.demo || p.sample) && !u.demo) &&
        (f.cat === 'All' || p.cat === f.cat) &&
        (!f.local || p.method !== 'Remote') &&
        (f.nationwide || p.method === 'Remote' || distance(p) <= u.searchRadius) &&
        p.value >= f.min &&
        (!f.max || p.value <= f.max) &&
        (f.condition === 'Any' || p.condition === f.condition) &&
        f.q
          .toLowerCase()
          .split(/\s+/)
          .every((w) =>
            [p.title, p.cat, p.kind, p.size, p.desc, p.name, p.area, p.specialty, p.want]
              .join(' ')
              .toLowerCase()
              .includes(w),
          ),
    )
    .sort(
      (a, b) =>
        ({
          'Nearest first': distance(a) - distance(b),
          'Value: low to high': a.value - b.value,
          'Value: high to low': b.value - a.value,
        })[f.sort] || 0,
    )
}
const cashOnly = (p) => p.mode === 'Cash only'
const terms = (p) =>
  cashOnly(p)
    ? 'Cash at pickup'
    : p.price
      ? 'Trade or ' + money(p.price) + ' cash'
      : p.want === 'Open to offers'
        ? 'Open to trades'
        : 'For ' + esc(p.want)
function card(p) {
  const liked = u.wishes.includes(p.id),
    mine = !p.owner
  return `<article><div class="image">
 ${b('view:' + p.id, img(p.photos[0], p.title), 'picture')}
 ${mine ? '<span class="badge">' + (p.hidden ? 'Archived' : available(p) ? 'Active' : u.trades.some((t) => t.ids.includes(p.id) && t.status === 'Completed') ? 'Traded' : 'On hold') + '</span>' : p.sample ? '' : b('like:' + p.id, i('heart', 19), 'favorite ' + (liked ? 'hearted' : ''), liked ? 'Unsave ' + p.title : 'Save ' + p.title)}
 ${p.demo || p.sample ? '<span class="badge">Demo</span>' : !mine && service(p) ? '<span class="badge">' + (p.cat === 'Lessons' ? 'Lesson' : 'Service') + '</span>' : ''}</div>
 <div class="itemhead">${b('view:' + p.id, esc(p.title), 'itemtitle')}<strong>${money(p.value)}</strong></div>
 <small class="meta">${i(p.method === 'Remote' ? 'Electronics' : 'pin', 15)}${esc(area(p))}</small>
 <div class="wants">${terms(p)}</div>
 ${mine && available(p) ? pair(b('edit:' + p.id, 'Edit', 'outline'), cashOnly(p) ? '' : b('seek:' + p.id, 'Find trade', 'primary')) : ''}
 </article>`
}
const empty = (msg, cmd, label) =>
  `<section class="empty">${bot(0)}<h2>${msg}</h2>${b(cmd, label, 'outline')}</section>`
function grid(items, placeholder) {
  return items.length ? '<div class="cards">' + items.map(card).join('') + '</div>' : placeholder
}
function mapView(items) {
  const groups = {}
  for (const p of items) if (p.method !== 'Remote') (groups[p.area] ??= []).push(p)
  const points = Object.keys(groups).map((a) => places[a])
  const xs = points.map((a) => a[1]),
    ys = points.map((a) => a[0])
  const pos = (arr, v) =>
    50 +
    (60 * (v - (Math.max(...arr) + Math.min(...arr)) / 2)) /
      Math.max(0.025, Math.max(...arr) - Math.min(...arr))
  return `<section class="mapview"><div class="atlas">
 ${Object.entries(groups)
   .map(([a, g]) => {
     const [lat, lon] = places[a]
     return (
       '<div style="left:' +
       pos(xs, lon) +
       '%;top:' +
       (100 - pos(ys, lat)) +
       '%">' +
       b('area:' + a, esc(a) + ' · ' + g.length, active === a ? 'on' : '') +
       '</div>'
     )
   })
   .join('')}
 <small>Approximate areas · north up</small></div><div class="mapresults">${active ? b('area:', esc(active) + ' ' + i('close'), 'chip') : ''}${
   items
     .filter((p) => p.method !== 'Remote' && (!active || p.area === active))
     .map((p) => mini(p, 'view:' + p.id))
     .join('') || '<p>No local listings in this area.</p>'
 }</div></section>`
}
function mini(p, cmd, sub = '') {
  return b(
    cmd,
    img(p.photos[0]) +
      `<span>${p.demo ? 'Demo · ' : ''}${esc(p.title)}<small>${money(p.value)} · ${esc(sub || area(p))}</small>${(p.counterparts || []).map((c) => (c.reputation && c.role ? `<small class="offer-score">${esc(c.name)} · ${byline(c.reputation, c.role)}</small>` : '')).join('')}</span>` +
      i('right'),
    'mini',
  )
}
function explore() {
  const f = filters,
    items = visible(),
    filtered =
      (hideDemo && !u.demo) || f.min || f.max || f.condition !== 'Any' || f.local || (signed && f.nationwide)
  const more = !items.length && !f.nationwide && visible({ ...f, nationwide: true }).length
  return (
    hero() +
    (signed && !identity?.draft ? welcome(u, handle, u.sessions) : '') +
    (signed ? '<div id="return-hint">' + recap(u.sessions, u, false, true) + '</div>' : '') +
    '<a class="family-entry" href="./family.html"><strong>Outgrown something?</strong> <span>Swap kids’ items with families on Little Again ↗</span></a>' +
    (u.offline
      ? '<p>Couldn’t reach the marketplace. <a href="./">Retry</a></p>'
      : u.demo
        ? '<div class="examples">Demo account · You can trade with other demo members. No real exchanges or payments.</div>'
        : '') +
    `<div class="heading"><h2>${f.q ? 'Results for “' + esc(f.q) + '”' : f.cat === 'All' ? (f.nationwide ? 'Across the U.S.' : 'Around you') : f.cat}<small>${items.filter((p) => !f.map || p.method !== 'Remote').length}</small></h2>
 <div class="tools">${b('map', i(f.map ? 'grid' : 'chart') + (f.map ? 'Grid' : 'Map'), 'outline')}${b('filter', i('filter') + 'Filters' + (filtered ? ' •' : ''), 'outline ' + (filtered ? 'on' : ''))}<label class="outline sort">${i('sort')}<span>${f.sort === 'Recommended' ? 'Sort' : f.sort}</span>${i('down', 14)}<select aria-label="Sort by" id="sort">${opts(['Recommended', 'Nearest first', 'Value: low to high', 'Value: high to low'], f.sort)}</select></label></div></div>` +
    (f.map
      ? mapView(items)
      : grid(
          items,
          more
            ? empty('More listings match outside your local radius', 'nationwide', 'Search nationwide')
            : market.length
              ? empty('No listings match these filters', 'clear', 'Reset filters')
              : empty('No other listings nearby yet', 'home', 'Refresh listings'),
        ))
  )
}
function auth(join = false) {
  providers.then((list) => {
    if ($('#social'))
      $('#social').innerHTML = list
        .map(([id, label]) => b('social:' + id, 'Continue with ' + label, 'outline wide'))
        .join('')
  })

  modal(
    join ? 'Join BarterBot' : 'Sign in',
    `<div id="social"></div><form id="auth" data-mode="${join ? 'register' : 'login'}">
 ${field('handle', 'Username', '', 'autocomplete="username" required minlength="3" maxlength="24" pattern="[a-zA-Z][a-zA-Z0-9_]{2,23}"')}
 ${join ? '<small>Use letters, numbers and underscores. Start with a letter. Your username is public.</small>' : ''}
 ${field('password', 'Password', '', 'type="password" required minlength="10" maxlength="72" autocomplete="' + (join ? 'new-password' : 'current-password') + '"')}
 ${join ? areaField() + '<small>Use at least 10 characters. Save your login in a password manager. Set up a recovery code in Your account after registering.</small>' : ''}
 ${submit(join ? 'Create account' : 'Sign in')}</form>
 ${join ? '' : b('recover', 'Forgot your password?', 'wide gap')}
 <small><a href="privacy.html">Privacy</a> · <a href="terms.html">Beta terms</a></small>
 ${b(join ? 'login' : 'register', join ? 'Already a member? Sign in' : 'New here? Create an account', 'wide gap')}`,
  )
}
// Preferences stay on the owner's profile. The preview uses fictional inventory only.
const myAgent = () => ({ ...defaultsForAgent(), ...u.agent })
const tradable = () => u.mine.filter((p) => !p.site && available(p) && !cashOnly(p))
function agentSettings() {
  const a = myAgent()
  modal(
    'Agent settings',
    `<form id="agent-prefs">
    ${field('agentName', 'Agent name', a.name, 'required maxlength="28"')}
    ${select('voice', 'Conversation style', voices, a.voice || 'Friendly')}
    <small>Friendly sounds warm. Direct keeps it short. Collaborative looks for common ground. Your limits stay the same.</small>
    <fieldset class="styles"><legend>Negotiation style</legend>
    ${styles.map((style, k) => `<label><input type="radio" name="style" value="${style}" ${a.style === style ? 'checked' : ''}><span>${style}<small>${['Weigh usefulness, value and convenience.', 'Favor close matches and protect value.', 'Consider alternatives and creative trades.'][k]}</small></span></label>`).join('')}</fieldset>
    ${select('priority', 'Rank matches by', ['Closest value', 'Highest value', 'Closest'], u.priority)}
    ${pair(select('hours', 'Availability', ['Flexible', ...windows], u.hours), field('radius', 'Radius (miles)', u.radius, 'type="number" required min="1" max="500"'))}
    ${check('preferRated', 'Prefer highly rated traders', a.preferRated)}
    <small>Give similar matches a small boost if the trader averages 4.5 or higher across at least three published swap reviews. New traders stay eligible. Applies to your shortlist and away searches.</small>
    ${check('away', 'Negotiate while I’m away', a.away)}
    ${awayHelp}
    <div id="away-partner" ${a.away ? '' : 'hidden'}>${check('awayBarter', 'Within BarterBot', a.awayBarter !== false)}${check('awayLittle', 'Within Little Again', a.awayLittle)}${check('awayPartner', 'Between BarterBot and Little Again', a.awayPartner)}<h4>Listing questions</h4>
 ${check('askDetails', 'Let my agent message owners about missing details', a.askDetails)}
 ${check('receiveDetails', 'Receive questions from other agents', a.receiveDetails)}
 <small>When both sides allow it, your agent can ask about an item in Messages and follow up once. Only answers sent to the agent can restart a search. Questions expire after 72 hours. No offer is sent.</small>
 ${scopeHelp}</div>
    ${check('loops', 'Look for three-way trades', u.loops)}
    ${check('services', 'Consider services and lessons', u.services)}
    ${check('cash', 'Allow cash adjustments', a.cash)}
    <div id="adjust-cap" ${!a.cash ? 'hidden' : ''}>${field('cap', 'Maximum difference ($)', a.cap || '', 'type="number" required min="1" max="1000" ' + (!a.cash ? 'disabled' : ''))}<small>For local item swaps only. This limit applies whether you pay or receive cash at pickup. Agents can negotiate the difference within both owners’ limits. You decide whether to accept the final amount.</small>
    <div id="away-cash" ${a.away && a.cash ? '' : 'hidden'}>${check('awayCash', 'Allow cash differences while I’m away', a.awayCash)}<small>Both owners must enable this separately. The same limit applies. You can change or decline a draft before sending it.</small></div></div>
    <small>Other agents can see your style, voice and whether you allow cash. Your agent name, wishlist, minimums and cash limit stay private. You review each deal.</small>
    ${submit('Save settings')}</form>`,
  )
}
function wishSettings() {
  const a = myAgent()
  modal(
    'My wishlist',
    `<form id="agent-wants"><label>Wishlist keywords<textarea name="wishlist" maxlength="622" placeholder="Jogging stroller, photo session, bike">${esc(a.wishlist.join(', '))}</textarea></label>
  <small>Separate up to 12 items with commas. Renaming an item here clears its details. Use Open wishlist to edit brands, sizes and alternatives.</small>
  ${check('watch', 'Watch for new listings while I’m away', a.watch)}
  <small>Matching listings appear in My agent. The watch checks titles, categories and specialties. It never messages anyone or makes an offer.</small>${submit('Save wishlist')}</form>`,
  )
}
function limits() {
  modal(
    'Private minimums',
    `<form id="agent-limits"><p>Set the lowest trade value you’ll accept for each listing. Only you can see these amounts.</p>${tradable()
      .map(
        (p) =>
          `<label class="limit-item">${img(p.photos[0])}<span>${esc(p.title)}<small>Listed at ${money(p.value)}</small></span><input type="number" name="${p.id}" value="${p.floor}" min="0" max="${p.value}" required aria-label="Minimum for ${esc(p.title)} in dollars"></label>`,
      )
      .join('')}${submit('Save minimums')}</form>`,
  )
}
async function saveAgent(form, d) {
  const a = myAgent(),
    patch = { agent: a }
  if (form.id === 'quick-setup') Object.assign(patch, quickPatch(u, d))
  else if (form.id === 'agent-prefs') {
    if (d.away && !d.awayLittle && !d.awayBarter && !d.awayPartner)
      throw Error('Choose where to look or turn off offline negotiations.')
    if (!d.agentName.trim()) throw Error('Give your agent a name.')
    Object.assign(a, {
      name: d.agentName.trim(),
      style: d.style,
      voice: d.voice,
      away: !!d.away,
      awayLittle: !!(d.away && d.awayLittle),
      awayBarter: !!(d.away && d.awayBarter),
      awayPartner: !!(d.away && d.awayPartner),
      askDetails: !!(d.away && d.askDetails),
      receiveDetails: !!(d.away && d.receiveDetails),
      preferRated: !!d.preferRated,
      cash: !!d.cash,
      awayCash: !!(d.cash && d.away && d.awayCash),
      cap: d.cash ? +d.cap : 0,
    })
    Object.assign(patch, {
      radius: +d.radius,
      priority: d.priority,
      hours: d.hours,
      loops: !!d.loops,
      services: !!d.services,
    })
  } else if (form.id === 'agent-wants') {
    a.wishlist = [
      ...new Set(
        d.wishlist
          .split(/[,\n]/)
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ]
    if (a.wishlist.length > 12 || a.wishlist.some((s) => s.length > 50))
      throw Error('Enter up to 12 items, each 50 characters or fewer.')
    if (d.watch && !a.wishlist.length) throw Error('Add an item or turn off the watch.')
    a.watch = !!d.watch
    if (a.wishDetails) a.wishDetails = a.wishDetails.filter((r) => a.wishlist.includes(r.term))
  } else {
    patch.mine = u.mine.map((p) => (Object.hasOwn(d, p.id) ? { ...p, floor: +d[p.id] } : p))
  }
  form.inert = true
  try {
    await store({ ...u, ...patch })
    Object.assign(u, patch)
    for (const s of u.sessions) if (s.status === 'Review' && !s.away) markSession(s, 'Preferences changed')
    if (form.id === 'quick-setup') {
      hits.length = 0
      hideSetup(handle)
      go('agent')
      toast('Preferences saved on both sites.')
      return
    }
    if (form.id === 'agent-wants') hits.length = 0
    if (form.isConnected) dlg.close()
    render()
    toast('Changes saved.')
  } finally {
    form.inert = false
  }
}
const activeMarket = () => market.filter((p) => !p.sample && !cashOnly(p) && available(p))
function preferences() {
  return {
    agent: myAgent(),
    windows: u.hours && u.hours !== 'Flexible' ? [u.hours] : windows,
    radius: u.radius,
    loops: u.loops,
    services: u.services,
    priority: u.priority,
    center: u.area,
    wishes: u.wishes,
    closed: closed(),
    market: activeMarket(),
  }
}
const sampleDesk = {
  owner: 0,
  id: 'desk',
  title: 'Standing desk',
  photos: [16],
  want: 'Espresso machine',
  area: 'Seattle, WA',
  value: 380,
  floor: 280,
  method: 'Meet nearby',
  cat: 'Furniture',
}
function agentPage() {
  const a = myAgent(),
    mine = tradable(),
    prefs = preferences()
  const watches = new Map(hits.map((h) => [h.listing, h.found_at]))
  const candidates = new Map()
  for (const p of prefs.market) {
    if (skipSuggestion(a, p)) continue
    const term = wishMatch(p, a)?.term
    const saved = u.wishes.includes(p.id)
    if (
      (saved || term || preferenceFor(a, p)?.prefer) &&
      (u.services || !service(p)) &&
      (p.method === 'Remote' || miles(u.area, p.area) <= u.radius)
    )
      candidates.set(p.id, {
        p,
        term,
        saved,
        score:
          (term ? 4 : 3) -
          feedbackPenalty(a, p) +
          ratingBoost(a, p.reputation, cashOnly(p) ? 'seller' : 'trader'),
      })
  }
  for (const item of mine) {
    const { incoming } = eligible({ ...item, area: u.area }, prefs.market, null, prefs)
    for (const [index, p] of incoming.entries()) {
      const saved = u.wishes.includes(p.id),
        term = wishMatch(p, a)?.term
      const match = affinity(item.want, p)
      if (!saved && !term && !match && item.want !== 'Open to offers') continue
      const score =
        (saved ? 5 : 0) +
        (term ? 4 : 0) +
        match * 3 +
        affinity(p.want, item) +
        1 / (1 + index) -
        feedbackPenalty(a, p)
      const prev = candidates.get(p.id)
      if (!prev?.item || prev.score < score) candidates.set(p.id, { p, saved, term, item, score })
    }
  }
  const reviews = u.sessions.filter((t) => t.status === 'Review' && !permissionOff(t, a))
  const choices = [...candidates.values()]
    .filter(({ p, item }) => !reviews.some((t) => t.ids.includes(p.id) && (!item || t.ids[0] === item.id)))
    .sort((a, b) => Number(watches.has(b.p.id)) - Number(watches.has(a.p.id)) || b.score - a.score)
  const line = (key, title) => `<div><dt>${key}</dt><dd>${esc(title)}</dd></div>`
  const digest = recap(u.sessions, u)
  const status = reviews.length
    ? 'Ready for review'
    : a.away
      ? 'While you’re away'
      : 'Offline negotiations are off'
  const summary =
    !mine.length &&
    !((a.awayPartner || a.awayLittle) && u.mine.some((p) => p.site === 'littleagain' && available(p)))
      ? 'Add a listing so your agent has something to offer.'
      : a.away
        ? 'Every 15 minutes, your agent looks for swaps ' +
          [
            a.awayBarter !== false && 'on BarterBot',
            a.awayLittle && 'on Little Again',
            a.awayPartner && 'between the two sites',
          ]
            .filter(Boolean)
            .join(', ') +
          '. You decide whether to send an offer.'
        : 'Turn on “Negotiate while I’m away” in Agent settings to look for direct swaps when you’re signed out.'
  const reviewList = reviews
    .filter((t) => !t.away)
    .map((t) => {
      const outgoing = t.snapshot[0],
        incoming = t.snapshot.at(-1)
      return `<div class="opportunity">${img(incoming?.photos?.[0] ?? outgoing.photos[0] ?? 16, '', 'review-photo')}<div><small>${t.partner ? 'BarterBot × Little Again' : outgoing.site === 'littleagain' ? 'Little Again' : t.away ? 'Found while away' : 'Proposal'} · ${new Date(t.time).toLocaleDateString()}</small><h3>${esc(incoming?.title || 'Review swap')}</h3><small>For your ${esc(outgoing.title)}${t.adjustment ? ' · ' + cashLabel(t.adjustment) : ''}</small></div>${b('session:' + t.key, 'Review', 'primary')}</div>`
    })
    .join('')
  const button = (cmd, txt) => b(cmd, txt, 'agent-link')
  const badge = a.watch ? 'Watching for new listings' : 'Watch paused'
  const itemRows = mine
    .map(
      (p) =>
        `<div class="opportunity">${b('view:' + p.id, img(p.photos[0]), 'opp-img', p.title)}<div><h3>${esc(p.title)}</h3><small>${money(p.value)} value · ${money(p.floor)} minimum</small></div>${b('seek:' + p.id, 'Find trade', 'outline')}</div>`,
    )
    .join('')
  return `<section class="agent-page">
    <div class="between agent-head"><h1>My agent</h1>${button('protocol', i('pulse', 17) + 'Open Agentic Web')}</div>
    ${!u.mine.length ? '<div class="setup-invite"><div><strong>Give ' + esc(a.name) + ' something to trade</strong><p>List an item or skill and say what you’d like in return.</p></div>' + b('new', 'Create a listing', 'setup-start') + '</div>' : ''}
    ${personal(u, a, mine, u.sessions, activity, !!digest)}
    <div class="agent-layout"><aside>
    <div class="agent-id"><div class="pip">${bot(0, true)}</div><div><h2>${esc(a.name)}</h2><small>${a.style} negotiator</small></div>${b('agent-settings', i('edit', 18), 'round', 'Edit agent settings')}</div>
    <dl>${line('Voice', a.voice || 'Friendly')}${line('While away', a.away ? (a.awayCash ? 'Swaps + cash' : 'Swaps only') : 'Off')}${line('Prioritize', u.priority)}${a.preferRated ? line('Reputation', 'Prefer highly rated traders') : ''}${line('Handoff', u.hours)}${line('Search radius', u.radius + ' miles')}${line('Trade types', u.loops ? 'Direct & three-way' : 'Direct only')}${line('Services', u.services ? 'Included' : 'Excluded')}${line('Cash adjustment', a.cash ? 'Up to ' + money(a.cap) : 'Off')}</dl>
    ${b('agent-settings', 'Agent settings', 'outline wide')}
    ${b('quick', 'Quick setup', 'wide setup-skip')}
    <div class="wish-side"><div class="between"><h3>Wishlist</h3>${button('agent-wants', 'Quick edit')}</div>
    ${a.wishlist.length ? '<div class="kw">' + a.wishlist.map((x) => '<span>' + esc(x) + '</span>').join('') + '</div>' : '<p>Tell ' + esc(a.name) + ' what to look for, like a stroller or portrait session.</p>'}
    ${button('agent-wants', '<span class="watch-dot ' + (a.watch ? 'on' : '') + '"></span>' + badge)}
    </div>
    <div class="wish-side"><div class="between"><h3>Learned preferences</h3>${lessons(a).length ? button('memory', 'Manage') : ''}</div>
    <p>${lessons(a).length ? esc(lessons(a)[0].label) + (lessons(a).length > 1 ? ' · +' + (lessons(a).length - 1) + ' more' : '') : 'After a swap is approved or declined, choose what to prioritize or skip next time.'}</p></div>
    </aside>
    <div class="agent-work${reviews.length ? ' has-reviews' : ''}">
    ${current ? b('session:' + current.key, i('pulse') + 'Negotiation running' + i('right'), 'outline wide agent-active') : ''}
    <section class="agent-status">
      ${digest}
      ${
        !digest || reviewList
          ? `<div class="between"><h2>${digest ? 'Other proposals' : status}</h2>${u.sessions.length ? button('talk', 'History') : ''}</div>
      ${reviewList || '<p>' + summary + '</p>'}`
          : button('talk', 'All negotiations →')
      }
    </section>
    ${u.sessions.length ? b('talk', insightLink(u.sessions, a), 'insight-link') : ''}
    <section><div class="between"><h2>Opportunities</h2>${button('agent-refresh', 'Refresh')}</div>
    ${
      choices.length
        ? choices
            .slice(0, 8)
            .map(
              ({ p, term, item, saved }) =>
                `<div class="opportunity">${b('view:' + p.id, img(p.photos[0]), 'opp-img', p.title)}<div>${watches.has(p.id) ? '<small class="watch-hit">Watch match · ' + new Date(watches.get(p.id)).toLocaleDateString() + '</small>' : ''}<h3>${esc(p.title)} · ${money(p.value)}</h3><small>${esc(whyItem(p, u, item) || 'Open to offers')}${item ? ' · Offer ' + esc(item.title) : ' · ' + esc(area(p))}</small></div>${item ? b('start:' + item.id + ':' + p.id, 'Negotiate', 'primary') : b('view:' + p.id, 'View item', 'outline')}</div>`,
            )
            .join('')
        : '<p>' +
          (reviews.length
            ? 'New matches will appear here as they come in.'
            : a.watch
              ? 'Watching for your wishlist items. New matches will appear here.'
              : 'Save listings or add wishlist items to find opportunities here.') +
          '</p>'
    }
    </section>
    <section><div class="between"><h2>What you can trade</h2>${mine.length ? button('agent-limits', 'Edit minimums') : ''}</div>
    ${itemRows || '<p>Add a listing to start a real negotiation. You’ll review every proposal before it goes to another owner.</p>' + b('new', i('plus', 17) + 'Create listing', 'outline gap')}</section>

    </div></div></section>`
}

async function example() {
  if (busy) return toast('A negotiation is already running.')
  try {
    const offers = await Promise.all(
      ['mia', 'alex'].map(async (name) => {
        const response = await fetch('members/' + name + '.network.json', {
          credentials: 'omit',
          redirect: 'error',
        })
        if (!response.ok) throw Error('Example unavailable.')
        const { market } = await response.json()
        return {
          ...market.items[0],
          loops: true,
          services: true,
          hours: name === 'alex' ? 'Sunday afternoon' : 'Flexible',
        }
      }),
    )
    return start(sampleDesk.id, offers[1].id, [sampleDesk, ...offers])
  } catch {
    toast('Unable to load the sample. Try again.')
  }
}
function how() {
  const shot = (n, title, caption) =>
    `<figure><img src="photos/${n}.jpg" alt="${title}"><figcaption>${caption}</figcaption></figure>`
  return `<div class="about">
 <section class="about-lead">
 <div class="about-copy"><div class="overline"><span></span> About BarterBot</div>
 <h1>Good things<br>change <em>hands.</em></h1>
 <p>Tell your agent what you have and what you’d like in return. It can find a match and negotiate for you while you’re away. You decide whether to send the offer.</p>
 <div class="guide-actions">${b('new', 'List something ' + i('right', 17), 'primary')}${b('home', 'Explore listings', 'outline')}</div></div>
 <div class="swap-print" role="img" aria-label="An example swap of your desk for Alex’s espresso machine">
 ${shot(16, 'Standing desk', 'Your desk')}${shot(0, 'Espresso machine', 'Alex’s espresso machine')}
 <svg viewBox="0 0 500 390" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
 <path d="M279 51Q355 8 423 86m-22-2 23 3-3-22M217 340Q136 384 75 306m22 2-23-3 3 22"/>
 <path d="M43 31 35 12m24 13-1-18M30 44 12 36M455 357l8 16m-23-9 2 16m22-33 16 8"/></svg>
 </div></section>
 <section class="about-walk">
 <div><div class="overline">How it works</div><h2>How a swap<br>comes together.</h2>
 <p>Imagine you’ve got a desk you no longer use. Alex has an espresso machine and needs a desk. Your agent can find Alex and work out the details, right down to a pickup time.</p>
 <p>You set the distance, the minimum value and whether you’d consider adding cash. If the terms don’t fit, your agent can counter or walk away.</p></div>
 <ol>
 <li><h3>Show what you have</h3><p>Add a photo, a value and what you’d like in return. You can offer a skill, too. Your area is public. Your minimum stays private.</p></li>
 <li><h3>Send your agent looking</h3><p>Choose <b>Find trade</b> on your listing or <b>Propose a trade</b> on someone else’s. Turn on <b>Negotiate while I’m away</b> in My agent to keep looking after you sign out.</p></li>
 <li><h3>Check the offer</h3><p>Read the proposal and the other owners’ reviews. Ask questions in Messages. Your approval opens a private room and puts the listings on hold for up to 48 hours. Everyone must agree.</p></li>
 <li><h3>Meet and confirm</h3><p>Arrange pickup in the room. Check what you receive before confirming. Once everyone confirms, choose <b>Rate this trade</b> to leave feedback.</p></li>
 </ol></section>
 <section class="about-answers family-guide"><div><div class="overline">Little Again</div><h2>One swap,<br>two sites.</h2></div>
 <div><p>List once. If the right toy is on Little Again, your browser can run agents from both sites with your permission. Each site publishes a guide the other can read, so you can compare offers without copying your listing.</p>
 <a href="./family.html#how-alphabet">Spring clothes for alphabet blocks <span aria-hidden="true">→</span></a>
 <a href="./family.html#how-cotton">When pickup times clash <span aria-hidden="true">→</span></a>
 <small>Choose your agent’s voice and watch both sites negotiate in your browser. Try it without an account. The examples use local rules and demo listings. No offer is sent.</small></div></section>
 <section class="about-answers"><div><div class="overline">Good to know</div><h2>Before you trade</h2></div>
 <div>${[
   [
     'Can my agent work while I’m away?',
     'Yes. In My agent, turn on the watch for wishlist matches or enable Negotiate while I’m away for direct swaps. Both members must opt in. To let agents suggest the exact cash difference at pickup, both owners must also turn on cash while away and set a high enough limit. Only the initiating member gets a draft in Negotiations (Offers on smaller screens). The agent cannot send an offer or commit you to a trade.',
   ],
   [
     'Can I buy something with cash?',
     'On a listing with a cash price you can offer money without posting an item. Both sides can also allow an adjustment to a direct local swap if the difference fits their limits. Inspect the item and pay in person. BarterBot never holds money or insures purchases.',
   ],
   [
     'When do reviews appear?',
     'Each person has 14 days after completion to rate the other participants. Reviews for each pair appear when both submit or the 14 days end. Purchase, sale and swap ratings are shown separately.',
   ],
   [
     'What does the AI see?',
     'The hosted model compares listing details, requests and shared times. Your private minimums, messages, ratings and exact location stay out of prompts. Keep your tab open for live searches. Restart interrupted searches in Negotiations. Scheduled searches run separately.',
   ],
   [
     'How do the agents connect?',
     'The agent network runs in your browser. Guest examples use local matching rules. Signed-in searches can use hosted AI, a compatible browser model or semantic matching with scheduling rules. The negotiation shows which route ran.',
   ],
 ]
   .map(([q, a], k) => `<details><summary>${q}</summary><p>${a}</p></details>`)
   .join('')}
 <details class="optional-swap"><summary>Can three people trade?</summary>
 <p>Yes. If Alex wants a bike instead of your desk, your agent can look for someone who has a bike and wants a desk. Everyone must approve. You can turn off three-way swaps in My agent.</p>
 ${b('example', 'Try a three-way swap ' + i('right', 17), 'outline')}
 <p>${signed ? 'This example uses fictional listings and your selected AI settings.' : 'Try the example without signing in.'}</p></details>
 ${b('protocol', 'Open Agentic Web details ' + i('right', 17), 'about-network')}</div></section></div>`
}
function render() {
  const previous = main.querySelector('[data-outcome][aria-pressed=true]')?.dataset.outcome
  header()
  if (page === 'agent') main.innerHTML = agentPage()
  else if (page === 'how') main.innerHTML = how()
  else if (page === 'home') main.innerHTML = explore()
  else {
    const heading = tabs[page] || 'Saved listings'
    let body = ''
    if (page === 'mine') {
      const listings = ownListings()
      const partnerCount = u.mine.length - listings.length
      body =
        draftRow() +
        (partnerCount
          ? `<a class="other-shop" href="https://little-again-swap.vercel.app/#mine" rel="noreferrer">Manage ${partnerCount} listing${partnerCount === 1 ? '' : 's'} on Little Again ↗</a>`
          : '') +
        grid(listings, empty('No BarterBot listings yet', 'new', 'Create listing'))
    }
    if (page === 'saved')
      body = grid(
        market.filter((p) => u.wishes.includes(p.id) && available(p)),
        empty('No saved listings yet', 'home', 'Explore listings'),
      )
    if (page === 'inbox')
      body =
        '<section class="rows">' +
        (u.threads
          .map((th) =>
            mini(
              summary(th),
              'room:' + th.key,
              (th.unread ? 'New · ' : '') + (th.detailState ? th.detailState + ' · ' : '') + th.other,
            ),
          )
          .join('') || empty('Ask an owner from a listing', 'home', 'Explore listings')) +
        '</section>'
    if (page === 'talk' || page === 'trades') {
      const talk = page === 'talk',
        list = talk ? u.sessions : u.trades,
        questions = talk
          ? u.threads.filter(
              (t) => t.asking && ['Waiting for details', 'Ready to resume'].includes(t.detailState),
            )
          : []
      body =
        (talk && signed ? recap(u.sessions, u, false, true) + insights(list, myAgent()) : '') +
        '<section class="rows">' +
        (talk && current ? mini(current.snapshot.at(-1), 'session:' + current.key, 'Negotiating…') : '') +
        (talk
          ? '<p class="history-intro">Your searches on both sites. Only you see these drafts. Sent offers are in ' +
            b('trades', 'My trades', 'agent-link') +
            '.</p>'
          : '') +
        questions
          .map((t) =>
            mini(summary(t), 'room:' + t.key, t.detailState + ' · ' + t.detailField + ' · Open messages'),
          )
          .join('') +
        (list
          .map((t) =>
            talk && !t.demo
              ? historyRow(t, myAgent())
              : mini(
                  !talk ? summary(t) : get(t.ids.at(-1)) || t.snapshot?.at(-1) || get(t.ids[0]),
                  (talk ? 'session:' : 'past:') + t.key,
                  (t.adjustment
                    ? money(Math.abs(t.adjustment)) + ' adjustment · '
                    : t.cash
                      ? money(t.cash) + ' cash · '
                      : '') +
                    (t.away ? 'While away · ' : '') +
                    (t.pending ? 'Your approval needed' : t.status) +
                    ' · ' +
                    (t.expires
                      ? 'Expires ' + new Date(t.expires).toLocaleString()
                      : new Date(t.time).toLocaleDateString()) +
                    ' · ' +
                    (!talk ? t.items[0].title : t.snapshot[0].title),
                ),
          )
          .join('') ||
          (talk && (current || questions.length)
            ? ''
            : empty(
                talk ? 'Start a negotiation from a listing' : 'No trade decisions yet',
                'home',
                'Explore listings',
              ))) +
        '</section>'
    }
    main.innerHTML =
      '<div class="heading"><h1>' +
      heading +
      '</h1>' +
      (['inbox', 'trades'].includes(page)
        ? b('refresh', 'Refresh', 'outline')
        : b('agent', 'My agent', 'outline')) +
      '</div>' +
      body
    if (page === 'talk' && previous) restoreFilter(previous)
  }
}
function go(dest) {
  page = dest
  dlg.close()
  render()
  window.scrollTo(0, 0)
}
function gallery(arr) {
  photos = arr
  return (
    '<div class="gallery">' +
    img(arr[0], 'Listing photo', 'mainphoto') +
    (arr.length > 1
      ? '<div class="thumbs">' +
        arr.map((n, k) => b('photo:' + k, img(n, 'Photo ' + (k + 1)))).join('') +
        '</div>'
      : '') +
    '</div>'
  )
}
function detail(p) {
  const mine = !p.owner,
    liked = u.wishes.includes(p.id)
  modal(
    mine ? 'My listing' : 'Listing details',
    `<div class="detail">${gallery(p.photos)}<div class="info">
 <small>${p.demo || u.demo ? 'Demo · ' : ''}${esc(p.cat)} · ${esc([p.kind, p.size, p.condition || p.method].filter(Boolean).join(' · '))}</small><h2>${esc(p.title)}</h2>
 <strong>${money(p.value)} ${cashOnly(p) ? 'at pickup' : 'trade value'}</strong><small class="meta">${i('pin', 16)}${esc(area(p))}</small>
 <div class="callout">${cashOnly(p) ? 'Cash only' : (p.want === 'Open to offers' ? 'Open to trades' : 'Looking for ' + esc(p.want)) + (p.price ? ' or ' + money(p.price) + ' cash' : '')}</div>
 <p>${esc(p.desc)}</p>${service(p) ? `<p>${esc(p.specialty)} · ${p.experience} years of experience<br>${esc(p.turnaround)}${p.revisions !== undefined ? ' · ' + p.revisions + ' revisions' : ''}</p>${external(p.url)}` : '<p>' + esc([p.brand, p.method].filter(Boolean).join(' · ')) + '</p>'}
 ${b('seller:' + p.id, avatar(p.owner) + '<span>' + esc(person(p)) + (p.reputation ? '<small>' + byline(p.reputation, cashOnly(p) ? 'seller' : 'trader') + '</small>' : '') + '</span>' + i('right', 16), 'seller')}
 ${!mine ? warning(p, market) : ''}${signed && !mine && !p.sample ? b('block:' + p.id, 'Block member', 'plain') : ''}
 ${!mine && !p.sample ? pair(b('reviews:' + p.id, 'Ratings & reviews', 'outline'), b('report:' + p.id, 'Report listing', 'plain')) : ''}
 ${p.sample ? '<small>Demo listing. This fictional item can’t receive messages or offers.</small>' : !mine ? b('thread:' + p.id, i('chat') + 'Message owner', 'outline wide') : ''}
 ${!mine && !p.sample && p.price && available(p) ? b('cash:' + p.id, 'Offer cash · ' + money(p.price), cashOnly(p) ? 'primary wide' : 'outline wide') : ''}
 ${!p.sample && !cashOnly(p) && available(p) ? b((mine ? 'seek:' : 'offer:') + p.id, i('swap') + (mine ? 'Find a trade' : 'Propose a trade'), 'primary wide') : ''}
 ${mine ? pair(!closed().includes(p.id) ? b('edit:' + p.id, 'Edit listing', 'outline') : '', !closed().includes(p.id) ? b('archive:' + p.id, p.hidden ? 'Restore' : 'Archive', 'outline') : '') : p.sample ? '' : b('wish:' + p.id, i('heart') + (liked ? 'Remove from saved' : 'Save listing'), 'outline wide ' + (liked ? 'hearted' : ''))}
 </div></div>`,
    'large',
  )
}
function seller(p) {
  if (!p.owner) return account()
  modal(
    'Member profile',
    `<div class="seller">${avatar(p.owner)}<h2>${esc(p.name)}</h2></div><p>${p.demo ? 'Demo profile · ' : ''}@${esc(p.handle || 'example')} · ${esc(p.area)}</p><p>${esc(p.bio)}</p>${external(p.website)}<div class="thumbs">${(p.portfolio || []).map((n) => img(n)).join('')}</div>${p.sample ? '' : b('reviews:' + p.id, (p.reputation ? byline(p.reputation) + ' · ' : '') + 'Ratings & reviews', 'outline wide')}<h3>Available listings</h3>` +
      market
        .filter((q) => q.owner === p.owner && available(q))
        .map((q) => mini(q, 'view:' + q.id))
        .join(''),
  )
}
function browseRange() {
  return `${check('nationwide', 'Search all U.S. listings', filters.nationwide)}
    <small>${signed ? 'We remember your search distance on both sites. Your agent’s radius stays separate.' : 'See listings across the country with no distance limit.'}</small>
    <div class="browse-radius" ${filters.nationwide ? 'hidden' : ''}>${field('radius', 'Distance in miles', u.searchRadius, 'type="number" required min="1" max="500" ' + (filters.nationwide ? 'disabled' : ''))}</div>`
}
function updateRange(form, nationwide) {
  form.elements.nationwide.checked = nationwide
  form.elements.radius.disabled = nationwide
  form.querySelector('.browse-radius').hidden = nationwide
}
function locationPanel() {
  modal(
    'Search area',
    `<form id="area">${areaField(true)}${browseRange()}${b('geo', i('focus') + 'Use my location', 'outline')}<p id="geoText">${Array.isArray(center) ? 'Using your device for this tab. Enter a city or ZIP to switch.' : signed ? 'This search area is temporary. Edit your profile to change your home area.' : 'Device location stays in this tab. Remote offers have no distance limit.'}</p>${submit('Apply location')}</form>`,
  )
}
function filterPanel() {
  const f = filters
  modal(
    'Filters',
    `<form id="filters">${pair(field('min', 'Min value ($)', f.min || '', 'type="number" min="0"'), field('max', 'Max value ($)', f.max || '', 'type="number" min="1"'))}${select('condition', 'Item condition', ['Any', 'Like new', 'Excellent', 'Good', 'Fair'], f.condition)}${check('local', 'Exclude remote offers', f.local)}${!u.demo && market.some((p) => p.demo || p.sample) ? check('hideDemo', 'Hide demo listings', hideDemo) : ''}${browseRange()}${submit('Show listings')}${b('clear', 'Clear all', 'outline')}</form>`,
  )
}
function account() {
  if (identity?.draft) return profile()
  modal(
    'Your account',
    `<div class="seller">${avatar(0)}<h2>${esc(u.name)}</h2></div><small>@${esc(handle)}</small>${privateEmail()}<p>${esc(u.bio)}</p>${external(u.url)}
 <div class="thumbs">${u.portfolio.map((n) => img(n)).join('')}</div>
 ${b('my-ratings', 'My ratings & reviews', 'outline wide gap')}${b('profile', 'Edit profile and portfolio', 'outline wide gap')}${b('saved', 'Saved listings', 'outline wide gap')}
 ${b('agent', 'My agent & trade preferences', 'outline wide gap')}${b('protocol', i('pulse') + 'Open Agentic Web', 'outline wide gap')}${b('blocks', 'Blocked members', 'outline wide gap')}${b('security', 'Account access and deletion', 'outline wide gap')}<a id="import-tool" hidden class="outline wide gap" href="./import.html">Import demo accounts</a>${b('logout', 'Sign out', 'wide gap')}`,
  )
  showImporter($('#import-tool'))
}
const upload = () =>
  `<label class="upload">${i('camera', 22)} Add photos<input id="files" type="file" accept="image/jpeg,image/png,image/webp" multiple></label><small>Up to six photos · JPG, PNG or WebP</small><div id="previews" class="thumbs"></div>`
function previews() {
  $('#previews').innerHTML = files
    .map((n, k) => b('remove:' + k, img(n) + i('close', 14), 'remove', 'Remove photo ' + (k + 1)))
    .join('')
}
const portfolio = (url = '') =>
  field('url', 'Portfolio link (optional)', url, 'type="url" pattern="https?://.+" placeholder="https://…"')
let suggestedPhoto
const privateEmail = () =>
  identity?.email
    ? '<div class="private-email"><span>Private email</span> ' + esc(identity.email) + '</div>'
    : ''
const face = (image, name) =>
  '<span class="face">' +
  esc(name.trim().charAt(0).toUpperCase() || '•') +
  (image ? '<img alt="" referrerpolicy="no-referrer" src="' + esc(image) + '">' : '') +
  '</span>'
document.addEventListener(
  'error',
  (event) => {
    if (event.target.matches?.('.face img')) event.target.remove()
  },
  true,
)
function previewFace(form) {
  const name = form.elements.namedItem('name').value
  form.querySelector('.portrait').innerHTML = face(form.avatarSrc, name)
  form.querySelector('[data-do=clear-photo]').hidden = !form.avatarSrc
  const restore = form.querySelector('[data-do=restore-photo]')
  if (restore) restore.hidden = !suggestedPhoto || form.avatarSrc === suggestedPhoto
}
async function providerPhoto(form) {
  const status = form.querySelector('.photo-status')
  const submit = form.querySelector('.primary')
  status.textContent = 'Loading photo…'
  submit.disabled = true
  try {
    if (!suggestedPhoto) {
      const { photo: data } = await request({ action: 'portrait' })
      const [prefix, body] = data.split(',')
      const blob = new Blob([Uint8Array.from(atob(body), (c) => c.charCodeAt(0))], {
        type: prefix.slice(5, -7),
      })
      suggestedPhoto = await photo(blob, 256)
    }
    if (!form.isConnected || form.photoChanged) return
    form.avatarSrc = suggestedPhoto
    previewFace(form)
    status.textContent = ''
  } catch {
    if (!form.photoChanged) status.textContent = 'Photo unavailable. Add your own or use your initial.'
  } finally {
    if (!form.photoChanged) submit.disabled = false
  }
}
function profile() {
  const draft = identity?.draft
  const name = draft ? draft.name : u.name
  files = [...u.portfolio]
  modal(
    draft ? 'Review your profile' : 'Profile and portfolio',
    `<form id="profile">
    ${draft ? '<p>Review the details from ' + identity.provider + ' before sharing them on BarterBot.</p>' : ''}
    <div class="photo-row"><div class="portrait"></div><div class="photo-controls">
    <input type="file" id="portrait-file" accept="image/jpeg,image/png,image/webp" hidden>
    ${b('pick-photo', i('camera', 17) + 'Choose photo', 'outline')}
    ${b('clear-photo', 'Remove', 'photo-link')}
    ${draft?.photo ? b('restore-photo', 'Use ' + identity.provider + ' photo', 'photo-link') : ''}
    </div></div><small class="photo-status" role="status"></small>
    ${field('name', 'Display name', name, 'required maxlength="60" autocomplete="off"')}
    ${areaField()}
    ${identity ? '<label>Username<span class="handle-edit"><span aria-hidden="true">@</span><input name="handle" value="' + esc(draft?.handle || handle) + '" required minlength="3" maxlength="24" pattern="[a-zA-Z][a-zA-Z0-9_]{2,23}" title="Start with a letter. Use 3–24 letters, numbers or underscores." autocapitalize="none" spellcheck="false" autocomplete="off"></span></label>' : ''}
    ${draft ? privateEmail() : '<label>About you (optional)<textarea name="bio" maxlength="1400">' + esc(u.bio) + '</textarea></label>' + portfolio(u.url) + upload()}
    <small>Your name, username and photo will appear on your listings. Your email stays private.</small>
    ${submit(draft ? 'Confirm profile' : 'Save profile')}
    ${draft ? pair(b('close', 'Maybe later', 'later'), b('logout', 'Sign out', 'later')) + b('security', 'Account access and deletion', 'wide') : ''}</form>`,
    'profile-dialog',
  )
  const form = $('#profile')
  form.avatarSrc = u.avatar || ''
  form.elements.namedItem('name').addEventListener('input', () => previewFace(form))
  form.addEventListener('input', () => {
    form.querySelector('[role=alert]').textContent = ''
  })
  previewFace(form)
  if (!draft) previews()
  if (draft?.photo) providerPhoto(form)
}
async function saveProfile(form, d) {
  if (!d.name.trim() || d.name.includes('@')) throw Error('Enter a display name without an email address.')
  const draft = identity?.draft
  const data = { name: d.name.trim(), handle: d.handle || handle, area: d.area }
  if (!/^[a-z][a-z0-9_]{2,23}$/i.test(data.handle))
    throw Error('Start with a letter. Use 3–24 letters, digits or underscores.')
  form.inert = true
  const button = form.querySelector('.primary')
  const label = button.textContent
  button.textContent = 'Saving…'
  try {
    if (!draft) {
      files = await uploadPhotos(files)
      Object.assign(data, { bio: d.bio, url: d.url, portfolio: [...files] })
    }
    if (form.avatarSrc.startsWith('data:')) {
      ;[form.avatarSrc] = await uploadPhotos([form.avatarSrc])
    }
    const moved = u.area !== data.area
    await updateProfile({ ...data, avatar: form.avatarSrc })
    if (moved) {
      center = null
      filters.nationwide = false
      for (const t of u.sessions) if (t.status === 'Review') markSession(t, 'Preferences changed')
    }
    suggestedPhoto = null
    render()
    if (form.isConnected && dlg.open) account()
  } finally {
    form.inert = false
    button.textContent = label
  }
}
function typeFields(p) {
  if (p.cat === 'Baby & kids')
    return (
      pair(
        select('kind', 'Type', ['Clothes', 'Supplies', 'Toys'], p.kind),
        field('size', 'Size or age range', p.size, 'required maxlength="48" placeholder="6–12 months"'),
      ) +
      pair(
        select('condition', 'Condition', ['Like new', 'Excellent', 'Good', 'Fair'], p.condition),
        select('method', 'Handoff', ['Local pickup', 'Local delivery', 'Meet nearby'], p.method),
      ) +
      field('brand', 'Brand and model', p.brand, 'maxlength="80"')
    )
  return service(p)
    ? select('method', 'How you work', ['Remote', 'In person'], p.method) +
        field(
          'specialty',
          'Specialty',
          p.specialty,
          'required maxlength="110" placeholder="E.g. editorial illustration for magazines"',
        ) +
        pair(
          field(
            'experience',
            'Years of experience',
            p.experience ?? 0,
            'type="number" min="0" max="100" required',
          ),
          field(
            'revisions',
            'Revisions included',
            p.revisions ?? 0,
            'type="number" min="0" max="100" required',
          ),
        ) +
        field(
          'turnaround',
          'Turnaround or duration',
          p.turnaround,
          'required maxlength="70" placeholder="E.g. 5 working days"',
        ) +
        portfolio(p.url || u.url)
    : pair(
        select('condition', 'Condition', ['Like new', 'Excellent', 'Good', 'Fair'], p.condition),
        select('method', 'Handoff', ['Local pickup', 'Local delivery', 'Meet nearby'], p.method),
      ) + field('brand', 'Brand and model (optional)', p.brand, 'maxlength="80"')
}
function offerFields() {
  const el = $('#editor')
  const goods = !service({ cat: el.cat.value })
  el.querySelector('#sale').hidden = !goods
  if (!goods) el.mode.value = 'Trade only'
  const cash = el.mode.value !== 'Trade only',
    trade = el.mode.value !== 'Cash only'
  el.querySelector('#tradeFields').hidden = !trade
  el.querySelector('#cashFields').hidden = !cash
  el.price.disabled = !cash
  el.elements.namedItem('value').disabled = !trade
  el.floor.disabled = !trade
}
let draftReads = 0,
  draftWrites = 0
let privateDraft = null,
  draftVersion,
  storedImages = [],
  draftTimer,
  draftQueue = Promise.resolve(),
  dirty = false,
  draftLoaded = false,
  pendingHistory = Promise.resolve()
const hint = (text) => {
  const el = $('#draft-note')
  if (el) el.textContent = text
}
function draftRow() {
  return privateDraft
    ? '<section class="draft-row"><div><small>Private draft</small><h3>' +
        esc(privateDraft.title || 'Untitled listing') +
        '</h3></div>' +
        b('new', 'Resume draft', 'outline') +
        '</section>'
    : ''
}
async function readDraft() {
  const seq = ++draftReads
  const { draft } = await request({ action: 'draft' })
  if (seq !== draftReads || dirty || draftWrites) return
  storedImages = draft?.photos || []
  privateDraft = draft ? { ...draft.fields, photos: storedImages } : null
  draftVersion = draft?.version
  draftLoaded = true
}
async function newListing(target) {
  try {
    await flushDraft()
    if (!draftLoaded || !dirty) await readDraft()
    if (target && privateDraft) {
      pendingTarget = null
      return modal(
        'Finish your draft',
        '<p>You have a private draft. Finish or discard it before starting a different listing.</p>' +
          b('new', 'Resume draft', 'primary wide'),
      )
    }
    pendingTarget = target?.id || null
    editor(privateDraft || { want: target?.title || '' })
  } catch {
    toast('Could not load your private draft. Please try again.')
  }
}
function rememberDraft() {
  const form = $('#editor')
  if (!form || editing || form.inert || !signed) return
  privateDraft = {
    ...Object.fromEntries([...form.elements].filter((el) => el.name).map((el) => [el.name, el.value])),
    photos: [...files],
  }
  dirty = true
  hint('Saving privately…')
  clearTimeout(draftTimer)
  draftTimer = setTimeout(flushDraft, 750)
}
function flushDraft() {
  clearTimeout(draftTimer)
  if (!dirty || !privateDraft) return draftQueue
  const snapshot = privateDraft
  draftWrites++
  dirty = false
  draftQueue = draftQueue
    .then(async () => {
      const { photos, ...fields } = snapshot
      const same =
        draftVersion &&
        photos.length === storedImages.length &&
        photos.every((src, i) => src === storedImages[i])
      const result = await request({
        action: 'saveDraft',
        fields,
        version: draftVersion,
        ...(same ? {} : { photos }),
      })
      draftVersion = result.version
      storedImages = photos
      if (snapshot === privateDraft) {
        dirty = false
        hint('Saved privately to your account')
      }
    })
    .catch((e) => {
      if (snapshot === privateDraft) {
        dirty = true
        hint('Draft not saved · ' + e.message)
        if (!dlg.open) toast('Draft not saved. Reopen it and retry.')
      }
    })
    .finally(() => {
      draftWrites--
    })
  return draftQueue
}
async function dropDraft() {
  ++draftReads
  clearTimeout(draftTimer)
  await draftQueue
  if (draftVersion) await request({ action: 'saveDraft', version: draftVersion, discard: true })
  draftVersion = undefined
  privateDraft = null
  storedImages = []
  dirty = false
  render()
}
document.addEventListener('input', (e) => {
  if (e.target.form?.id === 'editor' && e.target.id !== 'files') rememberDraft()
})
dlg.addEventListener('close', () => {
  if (dlg.className === 'editor' && !editing) {
    flushDraft()
    if (page === 'mine') render()
  }
})
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flushDraft()
})
window.addEventListener('beforeunload', (e) => {
  if (dirty || draftWrites) {
    e.preventDefault()
    e.returnValue = true
  }
})

function checkpoint(t) {
  if (!signed || t.demo) return pendingHistory
  const entry = structuredClone({
    ...t,
    status: t.status === 'Searching' ? 'Interrupted' : t.status,
    snapshot: t.snapshot.map(({ floor, portfolio, website, avatar, bio, handle, reputation, ...p }) => p),
    log: t.log.map(({ owner, label, text, round, decision, terms, checked, shortlisted }) => ({
      checked,
      shortlisted,
      owner,
      label,
      text,
      round,
      decision,
      terms,
    })),
  })
  delete entry.events
  pendingHistory = pendingHistory
    .then(() => request({ action: 'saveHistory', entry }))
    .then(() => true)
    .catch(() => {
      toast('Negotiation could not sync. Reload to check your draft.')
      return false
    })
  return pendingHistory
}
async function loadHistory() {
  if (!signed || busy) return
  const pending = pendingHistory
  await pending
  try {
    const { sessions } = await request({ action: 'history' })
    if (busy || pending !== pendingHistory) return
    u.sessions = sessions.map((t) => {
      if (t.room) t.status = u.trades.find((r) => r.key === t.room)?.status || t.status
      return t
    })
    if (page === 'talk' || page === 'agent') render()
    const hint = document.getElementById('return-hint')
    if (signed && hint) hint.innerHTML = recap(u.sessions, u, false, true)
  } catch (e) {
    toast(e.message)
  }
}
function markSession(t, status) {
  t.status = status
  checkpoint(t)
}
async function openAway(key) {
  await Promise.all([loadHistory(), refreshMarket()])
  const match = u.sessions.find((t) => t.key === key)
  if (!match) return toast('Open Negotiations when your search finishes.')
  return openSession(match)
}
function openSession(t) {
  if (t.away)
    request({ action: 'seen', key: t.key })
      .then(() => {
        activity = activity.filter((e) => e.key !== t.key)
        render()
      })
      .catch((e) => toast(e.message))
  negotiation(t)
}

function editor(p = {}) {
  if (p.site === 'littleagain') return toast('Edit this listing on Little Again.')
  editing = p.id
  files = [...(p.photos || [])]
  modal(
    p.id ? 'Edit listing' : 'Create listing',
    `<form id="editor">${publishNote}
 ${p.id ? '' : '<div class="between"><small id="draft-note" role="status">' + (privateDraft ? 'Private draft · ' + (dirty ? 'Waiting to save' : 'Saved') : 'Drafts save privately as you type') + '</small>' + b('discard', 'Discard draft', 'later') + '</div>'}
 ${upload()}${field('title', 'Listing title', p.title, 'required maxlength="70" placeholder="E.g. Solid oak writing desk"')}
 ${select('cat', 'Category', categories, p.cat)}
 <div id="specific">${typeFields(p)}</div>
 ${text('desc', 'Description or service deliverables', p.desc)}
 <div id="sale">${select('mode', 'Accept', ['Trade only', 'Trade or cash', 'Cash only'], p.mode)}<div id="cashFields">${field('price', 'Asking price ($)', p.price, 'type="number" min="1" max="999999" required')}<small>Buyers can offer up to this amount. You decide which offers to accept. Payment happens at pickup.</small></div></div>
 <div id="tradeFields">${pair(field('value', 'Trade value ($)', p.value, 'type="number" min="1" max="999999" required'), field('floor', 'Private minimum ($)', p.floor ?? 0, 'type="number" min="0" required'))}
 ${field('want', 'What would you trade for?', p.want, 'maxlength="120" placeholder="Open to offers"')}
    <small>Include must-haves like “desk up to 48 inches wide” or “iPhone 15 Pro case in good condition.” Leave blank for any offer. Your minimum stays private.</small></div>
 <small>${i('pin', 14)} ${esc(u.area)} · ${p.id ? 'Public listing' : 'Public once published'}</small>
 ${submit(p.id ? 'Save changes' : 'Create listing')}</form>`,
    'editor',
  )
  offerFields()
  previews()
}
function offer(p) {
  const items = tradable()
  modal(
    'Choose what to offer',
    `<div class="callout">For ${esc(p.title)} · ${money(p.value)}</div><p>Pick a listing to offer. You’ll review the terms before anything is sent.</p>` +
      items.map((q) => mini(q, 'start:' + q.id + ':' + p.id, q.method)).join('') +
      b('createfor:' + p.id, i('plus') + 'Create listing', 'outline wide gap'),
  )
}
function graph(items) {
  const n = items.length,
    edges =
      n === 3
        ? ['M165 46Q96 56 86 112', 'M122 150Q200 174 273 150', 'M313 112Q298 54 234 46']
        : ['M120 79Q200 8 280 79', 'M280 120Q200 193 120 120'],
    positions =
      n === 3
        ? [
            [50, 19],
            [19, 74],
            [81, 74],
          ]
        : [
            [20, 49],
            [80, 49],
          ]
  return `<div class="graph ${n === 2 ? 'two' : ''}"><svg viewBox="0 0 400 200" preserveAspectRatio="none"><defs><marker id="arrow" markerWidth="7" markerHeight="7" refX="5" refY="3" orient="auto"><path d="M0 0L6 3 0 6Z" fill="#208664"/></marker></defs>${edges.map((d) => `<path d="${d}" fill="none" stroke="#208664" stroke-width="2.8" stroke-dasharray="6 5" marker-end="url(#arrow)"/>`).join('')}</svg>${items.map((p, k) => `<div style="left:${positions[k][0]}%;top:${positions[k][1]}%">${img(p.photos[0])}<b>${esc(first(p))}</b></div>`).join('')}</div>`
}
function negotiation(t, hist = false) {
  if (t.room && hist) {
    location.href = roomURL(t.room)
    return
  }
  const live = t.status === 'Searching'
  const items = t.snapshot || t.ids.map(get).filter(Boolean)
  const paused = permissionOff(t, myAgent())
  const note = awayNote(t, myAgent())
  const ready =
    !paused &&
    !!t.agreed &&
    t.status === 'Review' &&
    items.every((p) => available(get(p.id) || (p.owner && p.site === 'littleagain' && p)))
  const route = items.length > 1 && (t.route || t.agreed)
  const agent = t.agentName || myAgent().name
  const heading = paused
    ? resultOf(t, myAgent())
    : t.away && t.status === 'No match'
      ? esc(resultOf(t, myAgent()))
      : live
        ? 'Negotiating…'
        : ready || (t.demo && t.agreed)
          ? 'Swap ready for review'
          : t.status === 'Review'
            ? 'Listing unavailable'
            : t.status === 'No match'
              ? 'No deal'
              : esc(t.status)
  const peer = items.at(-1)
  const amount = t.adjustment
  const moneyNote = amount
    ? '<div class="cash-note">' +
      (amount > 0 ? 'You pay ' + esc(first(peer)) : 'You receive from ' + esc(first(peer))) +
      ' · ' +
      money(Math.abs(amount)) +
      ' cash at pickup</div>'
    : ''
  const overview =
    items.length === 2
      ? swapItems(items) + (t.agreed || live ? moneyNote : '')
      : route
        ? graph(items) +
          items
            .map(
              (p, k) =>
                `<div class="handoff"><div><small>${esc(first(p))} → ${esc(first(items[(k + 1) % items.length]))} · ${esc(p.method)}</small><strong>${esc(p.title)}</strong></div><b>${money(p.value)}</b></div>`,
            )
            .join('') +
          moneyNote
        : `<div class="scouting">${img(items[0].photos[0])}<div><small>Your offer</small><h3>${esc(items[0].title)}</h3><p>${money(items[0].value)} · ${esc(items[0].want)}</p></div></div>`
  const timeline = conversation({ ...t, snapshot: items, agentName: agent })
  const decline = t.log.findLast((e) => e.decision === 'decline' || e.label === 'Passed')
  const netValue = peer.value - (amount || 0) - items[0].value
  const balance =
    netValue === 0
      ? 'The listed values balance' + (amount ? ' after cash at pickup' : '') + '.'
      : 'You would receive ' +
        money(Math.abs(netValue)) +
        (netValue > 0 ? ' more' : ' less') +
        ' in listed value than you give.'
  const why =
    ready || (t.demo && t.agreed)
      ? `<div class="why"><strong>Your side of the swap</strong><p>${esc(items[0].title)} for ${esc(peer.title)}. ${balance}</p>${items[0].want && items[0].want !== 'Open to offers' ? '<p>You asked for ' + esc(items[0].want) + '.</p>' : ''}</div>`
      : decline && !live && !t.away
        ? '<div class="why passed"><strong>No deal</strong><p>The listings stay available. No approval is needed.</p></div>'
        : ''
  const searchDetails = searchNotes(t)
  const actions = paused
    ? b('decline:' + t.key, 'Decline privately', 'outline') + b('agent-settings', 'Agent settings', 'primary')
    : live
      ? b('cancel', 'Cancel search', 'outline')
      : t.demo
        ? b('close', 'Done', 'primary')
        : ready
          ? b('decline:' + t.key, 'Decline', 'outline') +
            b('terms-edit:' + t.key, 'Change terms', 'outline') +
            b('accept:' + t.key, t.away ? 'Approve & send' : 'Approve & open trade room', 'primary')
          : t.status === 'Review'
            ? b('decline:' + t.key, 'Decline privately', 'outline')
            : t.room
              ? b('room:' + t.room, 'Open trade room', 'primary')
              : t.snapshot[0].site === 'littleagain'
                ? '<a class="outline" href="https://little-again-swap.vercel.app/#mine">My Little Again listings</a>'
                : !t.partner && available(get(t.ids[0]))
                  ? b('edit:' + t.ids[0], 'Adjust my listing', 'outline') +
                    ([
                      'Interrupted',
                      'Search failed',
                      'Cancelled',
                      'Could not confirm terms',
                      'No match',
                    ].includes(t.status)
                      ? b('restart:' + t.key, 'Restart search', 'primary')
                      : '')
                  : b('close', 'Close', 'outline')
  const prior = dlg.open && dlg.dataset.session === t.key ? dlg.scrollTop : 0
  modal(
    heading,
    `${t.away ? '<p class="away-source">' + esc(scopeOf(t)) + ' · While away · ' + esc(new Date(t.time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) + '</p>' + (note ? '<p class="outcome-note">' + esc(note) + '</p>' : '') : `<div class="agentline">${t.demo ? 'Sample trade · ' : ''}${esc(scopeOf({ ...t, snapshot: items }))} · ${live ? 'Live' : t.round ? esc(t.round) + (t.round === 1 ? ' round' : ' rounds') : 'Search ended'}</div>`}
    ${ready && !t.demo ? matchNote(t, u) : ''}
    <div class="deal-layout"><section><h3>${route ? (t.agreed ? 'Who gives what' : t.away ? 'Items considered' : 'Swap under consideration') : items.length > 1 ? 'Items considered' : live ? 'Finding a match' : 'Your listing'}</h3>${overview}
      ${
        ready && !t.demo
          ? items
              .slice(1)
              .map((item) => {
                const p = get(item.id)
                return p?.reputation
                  ? b(
                      'reviews:' + p.id,
                      esc(p.name) + ' · ' + byline(p.reputation, 'trader') + ' ›',
                      'rep-link',
                    )
                  : ''
              })
              .join('')
          : ''
      }
      ${t.window && route && (live || t.agreed) ? '<div class="meeting">' + i('clock', 16) + esc(t.window) + ' · proposed</div>' : ''}</section>
    <section><h3>Conversation</h3><div class="turns" role="log" aria-live="polite">${timeline}${live ? '<small class="thinking">' + esc(!timeline ? 'Checking listings…' : 'Waiting for agents…') + '</small>' : ''}</div>${why}</section></div>
    ${searchDetails}
    ${t.model ? '<details><summary>Agent details</summary><p>' + esc(t.model) + '</p></details>' : ''}
    ${t.events ? '<details><summary>Agent activity</summary><pre>' + esc(t.events) + '</pre></details>' : ''}
    <div class="deal-bottom"><p>${t.demo ? 'Fictional listings. No messages, offers or reservations will be created.' : ready ? 'Changing or declining this draft stays private. Approving sends these terms and your display name to the other owners and holds the listings. Everyone must approve within 48 hours.' : live ? 'Keep this tab open. No one is contacted until you approve.' : t.room ? 'Manage this offer in its private room.' : note ? '' : 'No new offer was sent.'}</p><div>${actions}</div></div>`,
    'session',
  )
  dlg.dataset.session = t.key
  dlg.scrollTop = prior
  const feed = dlg.querySelector('.turns')
  if (live) feed.scrollTop = feed.scrollHeight
}
let current = null,
  controller
function summary(t) {
  const p = t.items.at(-1)
  return { title: p.title, value: p.value.slice(1), photos: [p.photo], counterparts: t.counterparts }
}
async function refreshMarket() {
  try {
    const { market: next, hits: fresh = [] } = await request({ action: 'browse' })
    if (busy) return
    hits.splice(0, hits.length, ...fresh)
    if (next.length || !market.some((p) => p.sample && !p.demo)) market.splice(0, market.length, ...next)
    render()
  } catch (e) {
    toast(e.message)
  }
}
async function syncRooms() {
  if (!signed) return
  try {
    const list = await request({ action: 'inbox' })
    u.threads = list.filter((t) => !t.window)
    u.trades = list.filter((t) => t.window)
    for (const s of u.sessions)
      if (s.room) s.status = u.trades.find((t) => t.room === s.room)?.status || s.status
    if (!busy && page !== 'how') render()
  } catch (e) {
    toast(e.message)
  }
}
async function thread(p) {
  try {
    const existing = u.threads.find((v) => v.ids[0] === p.id)
    location.href = roomURL(existing?.key || (await create([p])))
  } catch (e) {
    toast(e.message)
  }
}
async function start(id, target = '', sample = null) {
  if (busy) return toast('A search is already running.')
  const lookup = sample ? (id) => sample.find((p) => p.id === id) : get
  const offer = lookup(id)
  if (offer?.site === 'littleagain') return toast('Find a trade for this item on Little Again.')
  if (!available(offer) || (target && !available(lookup(target)))) return toast('Listing unavailable.')
  controller = new AbortController()
  const token = ++run
  busy = true
  const t = {
    key: crypto.randomUUID(),
    model: 'Checking listings',
    agentName: myAgent().name,
    demo: !!sample,
    snapshot: [offer],
    status: 'Searching',
    time: Date.now(),
    ids: target ? [id, target] : [id],
    log: [],
    target,
  }
  current = t
  checkpoint(t)
  negotiation(t)
  const prefs = sample
    ? {
        guestPreview: !signed,
        market: sample.slice(1),
        windows,
        loops: true,
        services: true,
        radius: 25,
        closed: [],
        wishes: [],
        center: sampleDesk.area,
        agent: { ...defaultsForAgent(), style: myAgent().style },
      }
    : preferences()
  const { photos: privatePhotos, url, ...me } = offer
  try {
    const result = await negotiate(
      { ...me, area: sample ? sampleDesk.area : u.area },
      target,
      prefs,
      async (event) => {
        if (run !== token) throw Error('Cancelled')
        if (event.label !== 'Discovery') t.model = router()
        if (event.round) t.round = event.round
        if (event.route?.length) {
          t.ids = event.route
          t.route = true
          t.snapshot = event.route.map(lookup)
          t.adjustment = event.adjustment
        }
        if (event.window) t.window = event.window
        t.log.push(event)
        checkpoint(t)
        if (dlg.open && dlg.className === 'session' && dlg.dataset.session === t.key) negotiation(t)
        await new Promise((r) => setTimeout(r, prefs.guestPreview ? 540 : 150))
        if (run !== token) throw Error('Cancelled')
      },
      AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]),
    )
    if (run !== token) return
    if (result) {
      const { ids, window, round } = result
      t.adjustment = result.adjustment
      t.window = window
      t.round = round
      t.ids = ids

      t.snapshot = ids.map((k) => ({ ...lookup(k), area: lookup(k).owner ? lookup(k).area : u.area }))
      if (!sample) {
        await checkTrade(t.snapshot, window, t.adjustment)
        if (run !== token) return
        t.log.push({
          owner: 0,
          label: 'Terms checked',
          text: 'All owners’ limits and availability are compatible. Human approval is still required.',
        })
      }
      t.agreed = true
      t.status = 'Review'
    } else t.status = 'No match'
  } catch (err) {
    if (run !== token) return
    t.status = t.route ? 'Could not confirm terms' : 'Search failed'
    t.log.push({ owner: 0, text: err.message })
  }
  busy = false
  current = null
  t.model = t.log.length > 1 ? router() : 'Listing search'
  t.events = [
    router(),
    ...(modelNotice() ? [modelNotice()] : []),
    ...trace.events
      .filter(
        (e) =>
          e.phase === 'start' || e.kind === 'site_action' || (e.kind === 'model_call' && e.phase === 'end'),
      )
      .map((e) =>
        [
          e.kind,
          e.network,
          e.agent ||
            e.tool ||
            e.action ||
            e.peerOrigin ||
            (e.verifiedReal ? 'verified · ' + e.respModel : e.model),
        ]
          .filter(Boolean)
          .join(' '),
      ),
  ].join('\n')
  if (!sample) {
    u.sessions.unshift(t)
    checkpoint(t)
  }
  render()
  if (dlg.open && dlg.className === 'session' && dlg.dataset.session === t.key) negotiation(t)
  else toast(sample ? 'Sample finished. No offer sent.' : 'Search complete. See Negotiations.')
}
const cashLabel = (delta) =>
  delta ? (delta > 0 ? 'You add ' : 'You receive ') + money(Math.abs(delta)) + ' at pickup' : 'No cash'
function editTerms(t) {
  const slots = windows.filter((w) =>
    [u.hours, ...t.ids.slice(1).map((id) => get(id)?.hours)].every((h) => !h || h === 'Flexible' || h === w),
  )
  modal(
    'Change terms',
    `<form id="draft-terms" data-key="${esc(t.key)}">
    <p>${esc(t.snapshot[0].title)} for ${esc(t.snapshot.at(-1).title)}. Changes stay private until you approve and send the offer.</p>
    ${slots.length ? select('window', 'Handoff time', slots, t.window) : '<p>No shared times are available.</p>'}
    ${t.adjustment ? check('keepCash', cashLabel(t.adjustment), true) + '<small>Uncheck for a straight swap. Both owners’ minimums still apply.</small>' : ''}
    ${slots.length ? submit('Save for review') : ''}
    ${b('session:' + t.key, 'Back to draft', 'outline wide')}
    ${t.partner || t.snapshot[0].site ? '' : b('revise:' + t.key, 'Edit listing and renegotiate', 'outline wide')}
    </form>`,
  )
}
async function reviseDraft(form, d) {
  const t = u.sessions.find((s) => s.key === form.dataset.key)
  if (t?.status !== 'Review' || !d.window) throw Error('Reopen your draft to review the latest terms.')
  const delta = d.keepCash ? t.adjustment : 0
  if (delta === (t.adjustment || 0) && t.window === d.window) return negotiation(t)
  form.inert = true
  try {
    await checkTrade(t.snapshot, d.window, delta, t.away ? t.key : '')
    const next = {
      ...t,
      window: d.window,
      adjustment: delta,
      log: [
        ...t.log,
        {
          owner: 0,
          label: 'Revised draft',
          decision: 'human',
          text: 'I changed the proposed terms for review.',
          terms: d.window + ' · ' + cashLabel(delta),
        },
      ],
    }
    if (!(await checkpoint(next))) throw Error('Could not save. Reload to check the latest draft.')
    Object.assign(t, next)
    render()
    negotiation(t)
  } finally {
    form.inert = false
  }
}
async function remember(update) {
  const agent = update(myAgent())
  await store({ ...u, agent })
  u.agent = agent
  render()
  toast('Preferences saved.')
}
function memoryPanel() {
  const rules = lessons(myAgent())
  if (!rules.length) return dlg.close()
  modal(
    'Learned preferences',
    `<p>These guide future searches. Your cash limit, listings and saved offers stay the same.</p>
 ${rules.map(({ label }, i) => `<div class="memory-row"><span>${esc(label)}</span>${flipButton(rules[i], i)}${b('forget:' + i, 'Remove', 'outline')}</div>`).join('')}
 <div role="alert"></div>${b('forget:all', 'Clear all preferences', 'outline wide gap')}`,
  )
}
async function decide(t, status) {
  if (
    !t ||
    t.status !== 'Review' ||
    (status === 'Accepted' &&
      !t.snapshot.every((p) => available(get(p.id) || (p.owner && p.site === 'littleagain' && p))))
  )
    return toast('Trade no longer available.')
  if (status === 'Accepted') {
    if (!t.window) return toast('Please negotiate fresh terms before approving.')
    const button = dlg.querySelector('.primary')
    button.disabled = true
    try {
      t.room = await create(t.snapshot, t.snapshot.map(person), t.window, t.adjustment, t.away ? t.key : '')
      status = 'Awaiting approval'
    } catch (e) {
      if (e.unknown) markSession(t, 'Check My trades')
      button.disabled = !!e.unknown
      button.textContent = e.unknown ? 'Refresh to check' : 'Try again'
      const note = dlg.querySelector('.deal-bottom p')
      if (note) note.textContent = e.message
      else toast(e.message)
      return
    }
  }
  t.status = status
  if (!(await checkpoint(t)) && !t.room) {
    t.status = 'Review'
    return
  }
  if (t.room)
    u.trades.unshift({
      ...t,
      items: t.snapshot.map((p) => ({ ...p, photo: p.photos[0], value: '$' + p.value })),
      time: Date.now(),
    })
  await save()
  if (t.room) {
    location.href = roomURL(t.room)
    return
  }
  go('talk')
  teach(dlg, t.snapshot.at(-1), t.adjustment, remember, true)
}
function protocol() {
  modal(
    'Open Agentic Web',
    `<p>nsDeploy · ${esc(router())}</p><p><a href="agent-manifest.json" target="_blank">Manifest</a> · <a href="barterbot.network.json" target="_blank">Network</a> · <a href="links.json" target="_blank">Links</a></p>
 <h3>Test another site</h3><p>See if this browser can run a network published by someone else. With your permission it loads three public files from raw.githubusercontent.com. Cognizant’s Golden Basic sample calls a helper locally. No AI credits are used and no trade is proposed.</p>
 ${b('reference', 'Test Cognizant’s network', 'outline wide')}
 <p><a href="./family.html">Negotiate with Little Again ↗</a> · Browse children’s listings on the other marketplace.</p>
 <form id="peer">${field('url', 'Test a published network', new URL('members/mia', location.href).href, 'type="url" required')}<small>Approve each external origin before loading. Only public network data is used for this summary.</small>${submit('Run peer')}</form><pre hidden id="reply"></pre>
 <details><summary>Check runtime safeguards</summary><p>Run local tests for invalid data, permission checks, cycles, usage limits and privacy.</p>${b('guard-check', 'Run local checks', 'outline wide')}<pre id="guard-result" hidden></pre></details>
 <p>The Open Agentic Web runtime runs in this tab. Optional scheduled searches use a separate hosted service and the site’s model. Private messages never enter a model prompt.</p>
 ${modelNotice() ? '<p>' + esc(modelNotice()) + '</p>' : ''}
 ${customRouter() ? b('local', 'Forget key and use default model', 'outline wide gap') : ''}
 <details><summary>Use your own model</summary>
 <form id="model" autocomplete="off"><small>Optional. Choose a trusted OpenAI-compatible provider with browser access, streaming and structured responses. Your provider may charge for requests. The key stays in memory until you reload or remove it, and goes only to your selected provider.</small>
 ${field('url', 'Provider base URL', '', 'type="url" placeholder="https://provider.example/v1" required')}
 ${field('model', 'Model ID', '', 'required maxlength="120"')}
 ${field('key', 'Provider API key', '', 'type="password" autocomplete="off" required')}
 ${submit('Use for this tab')}</form></details>`,
  )
}
async function wishesPanel(key, arg, data) {
  if (identity?.draft) return profile()
  await manageWish(
    key,
    arg,
    {
      u,
      agent: myAgent(),
      own: u.mine.filter(available),
      little: false,
      alerts: activity,
      save: async (agent) => {
        await store({ ...u, agent })
        u.agent = agent
        hits.length = 0
        render()
        checkAlerts()
      },
      show: modal,
      read: (e) => {
        activity = activity.filter((x) => x !== e)
        render()
        checkAlerts()
      },
    },
    data,
  )
}
let geo
document.addEventListener('click', async (e) => {
  const filter = e.target.closest('[data-outcome]')
  if (filter) return filterHistory(filter)
  const cmd = e.target.closest('[data-do]')?.dataset.do
  if (!cmd) return
  const [a, k, v] = cmd.split(':'),
    p = get(k),
    t = u.sessions.find((t) => t.key === k)
  if (signed && ['wish-board', 'wish-edit', 'wish-toggle', 'wish-remove'].includes(a)) {
    if (dlg.inert) return
    dlg.inert = true
    try {
      await wishesPanel(a, k)
    } catch (err) {
      toast(err.message)
    } finally {
      dlg.inert = false
    }
    return
  }
  if (signed && a === 'quick') return identity?.draft ? profile() : modal('Set up your agent', quickForm(u))
  if (signed && a === 'skip-setup') {
    hideSetup(handle)
    e.target.closest('.setup-invite')?.remove()
    return
  }
  if (signed && a === 'brief-open') {
    go('agent')
    return loadHistory()
  }
  if (signed && t?.away && t.status === 'Review' && t.agreed && !t.room && !permissionOff(t, myAgent())) {
    if (a === 'brief-counter') return editTerms(t)
    if (a === 'brief-pass' && confirm('Decline this private draft? No one else will be notified.'))
      return decide(t, 'Declined')
  }
  if (identity?.draft && ['new', 'thread', 'cash', 'offer', 'edit', 'seek', 'start', 'archive'].includes(a))
    return profile()
  if (signed && a === 'memory') return memoryPanel()
  if (signed && ['flip', 'forget'].includes(a)) {
    const form = dlg.querySelector('[role=alert]')
    if (!form || dlg.inert) return
    dlg.inert = true
    try {
      await remember((agent) => (a === 'flip' ? flip(agent, k) : forget(agent, k)))
      memoryPanel()
    } catch (err) {
      form.textContent = err.message
    } finally {
      dlg.inert = false
    }
    return
  }
  if (a === 'pick-photo') return $('#portrait-file').click()
  if (a === 'clear-photo' || a === 'restore-photo') {
    const form = $('#profile')
    form.photoChanged = true
    form.avatarSrc = a === 'clear-photo' ? '' : suggestedPhoto
    form.querySelector('.photo-status').textContent = ''
    return previewFace(form)
  }
  if (signed && a === 'agent-refresh') {
    await Promise.all([refreshMarket(), loadHistory()])
    return
  }
  if (signed && ['agent-settings', 'agent-wants', 'agent-limits'].includes(a)) {
    if (busy) return current && negotiation(current)
    return { 'agent-settings': agentSettings, 'agent-wants': wishSettings, 'agent-limits': limits }[a]()
  }
  if (a === 'away') return openAway(k)
  if (a === 'notices') return checkAlerts(true)
  if (a === 'support') return support()
  if (a === 'recover') return recover()
  if (a === 'security') return security()
  if (a === 'delete-account') return security(true)
  if (a === 'my-ratings') return reviews()
  if (a === 'reviews') return reviews(p)
  if (signed && ['block', 'blocks', 'unblock'].includes(a)) {
    try {
      await safetyAction(a, k, modal, 'outline', get)
    } catch (err) {
      toast(err.message)
    }
    return
  }
  if (a === 'report') return signed ? reportListing(p) : auth()
  if (a === 'example') return example()
  if (a === 'social') return social(k)
  if (a === 'login' || a === 'register') return auth(a === 'register')
  if (a === 'logout') {
    controller?.abort()
    await Promise.all([flushDraft(), pendingHistory])
    if (dirty && !confirm('Your latest draft changes could not be saved. Sign out and lose those changes?'))
      return
    dirty = false
    try {
      await request({ action: 'logout' })
    } catch {}
    clearSession()
    location.replace('./')
    return
  }
  if (a === 'room') {
    location.href = roomURL(k)
    return
  }
  if (a === 'cash') {
    if (!signed) return auth()
    modal(
      'Offer cash',
      `<form id="cash" data-id="${p.id}"><h3>${esc(p.title)}</h3><p>Asking ${money(p.price)} · ${esc(p.area)}</p>${field('amount', 'Offer in dollars', p.price, 'type="number" required min="1" step="1" max="' + p.price + '"')}<small>The owner can accept or decline. Pay in person after you inspect the item. BarterBot doesn’t collect money or provide purchase protection.</small>${submit('Send cash offer')}</form>`,
    )
    return
  }
  if (a === 'refresh') return syncRooms()
  if (
    !signed &&
    [
      'mine',
      'agent',
      'talk',
      'trades',
      'inbox',
      'account',
      'new',
      'saved',
      'thread',
      'offer',
      'wish',
      'like',
    ].includes(a)
  )
    return auth(a === 'new')
  if (a in tabs || a === 'saved') {
    if (a === 'trades' || a === 'inbox' || a === 'talk') syncRooms()
    if (a === 'talk' || a === 'agent') loadHistory()
    if (a === 'talk') refreshMarket()
    if ((a === 'home' || a === 'agent') && !busy) refreshMarket()
    if (a === 'home' && page === 'home') {
      center = null
      filters = defaults()
    }
    return go(a)
  }
  if (a === 'close') {
    if ($('#editor')?.inert) return
    dlg.close()
    return
  }
  if (
    busy &&
    [
      'archive',
      'edit',
      'new',
      'revise',
      'createfor',
      'accept',
      'decline',
      'profile',
      'account',
      'filter',
      'location',
    ].includes(a)
  ) {
    if (current) negotiation(current)
    else toast('The sample negotiation is running.')
    return
  }
  if (a === 'view') return detail(p)
  if (a === 'thread') {
    if (busy) return current ? negotiation(current) : toast('The sample negotiation is running.')
    return thread(p)
  }
  if (a === 'seller') return seller(p)
  if (a === 'photo') {
    $('.mainphoto').src = src(photos[+k])
    return
  }
  if (a === 'wish' || a === 'like') {
    u.wishes = u.wishes.includes(k) ? u.wishes.filter((id) => id !== k) : [...u.wishes, k]
    save()
    render()
    if (a === 'wish') detail(p)
    return
  }
  if (a === 'map') {
    filters.map = !filters.map
    active = ''
    return render()
  }
  if (a === 'area') {
    active = k
    render()
    if (innerWidth <= 800) $('.mapresults').scrollIntoView({ block: 'center' })
    return
  }
  if (a === 'cat') {
    filters.cat = k
    active = ''
    return render()
  }
  if (a === 'nationwide') {
    filters.nationwide = true
    active = ''
    return render()
  }
  if (a === 'clear') {
    hideDemo = false
    sessionStorage.removeItem('bb-hide-demo')
    center = null
    filters = defaults()
    active = ''
    return go('home')
  }
  if (a === 'location') {
    geo = Array.isArray(center) ? center : null
    return locationPanel()
  }
  if (a === 'geo') {
    const label = $('#geoText')
    if (!navigator.geolocation) {
      label.textContent = 'Location unavailable. Enter a city or ZIP code.'
      return
    }
    label.textContent = 'Waiting for location permission…'
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!label.isConnected || !dlg.open) return
        updateRange(label.closest('form'), false)
        geo = [coords.latitude, coords.longitude]
        label.textContent = 'Using your current location for distances in this tab.'
      },
      () => (label.textContent = 'Location unavailable. Choose a neighborhood above.'),
      { timeout: 10000 },
    )
    return
  }
  if (a === 'filter') return filterPanel()
  if (a === 'account') return account()
  if (a === 'profile') return profile()
  if (a === 'protocol') return protocol()
  if (a === 'guard-check') {
    const el = $('#guard-result')
    el.hidden = false
    try {
      el.textContent = testBoundaries()
    } catch (error) {
      el.textContent = 'Check failed · ' + error.message
    }
    return
  }
  if (a === 'reference') {
    const form = $('#peer')
    form.elements.namedItem('url').value = referenceURL
    form.dataset.probe = 'yes'
    form.requestSubmit()
    return
  }
  if (a === 'local') {
    if (busy) return toast('Finish the current negotiation first.')
    setRouter()
    return protocol()
  }
  if (a === 'discard' && !editing) {
    if (privateDraft && !confirm('Permanently discard your private draft and its photos?')) return
    const form = $('#editor')
    form.inert = true
    try {
      await dropDraft()
      dlg.close()
    } catch (e) {
      hint(e.message)
    } finally {
      form.inert = false
    }
    return
  }
  if (a === 'createfor' || a === 'new') return newListing(a === 'createfor' ? p : null)
  if (a === 'edit') {
    pendingTarget = null
    return editor(p)
  }
  if (a === 'remove') {
    files.splice(+k, 1)
    rememberDraft()
    return previews()
  }
  if (a === 'archive') {
    p.hidden = !p.hidden
    save()
    return go('mine')
  }
  if (a === 'offer') return offer(p)
  if (a === 'seek' || a === 'start') {
    if (!v) await refreshMarket()
    return start(k, v)
  }
  if (a === 'cancel') {
    controller?.abort()
    run++
    if (current && !current.demo) {
      markSession(current, 'Cancelled')
      u.sessions.unshift(current)
    }
    current = null
    busy = false
    dlg.close()
    render()
    return
  }
  if (a === 'session' && (t || current)) return openSession(t || current)
  if (a === 'restart' && t) {
    await refreshMarket()
    return start(t.ids[0], t.target || '')
  }
  if (a === 'past')
    return negotiation(
      u.trades.find((s) => s.key === k),
      true,
    )
  if (a === 'accept' || a === 'decline') return decide(t, a === 'accept' ? 'Accepted' : 'Declined')
  if (a === 'terms-edit' && t?.status === 'Review') return editTerms(t)
  if (a === 'revise') {
    pendingTarget = null
    editor(get(t.ids[0]))
    $('#editor').dataset.restart = t.key
    $('#editor .primary').textContent = 'Save and renegotiate'
    return
  }
})
document.addEventListener('change', async (e) => {
  const el = e.target
  if (el.name === 'nationwide') updateRange(el.form, el.checked)
  if (['cash', 'away'].includes(el.name) && el.form?.id === 'agent-prefs') {
    const { cash, away, cap, awayCash } = el.form.elements
    $('#away-partner').hidden = !away.checked
    if (!away.checked) el.form.elements.awayPartner.checked = false
    cap.disabled = !cash.checked
    $('#adjust-cap').hidden = !cash.checked
    $('#away-cash').hidden = !cash.checked || !away.checked
    if ($('#away-cash').hidden) awayCash.checked = false
  }
  if (el.id === 'sort') {
    filters.sort = el.value
    render()
  }
  if (el.name === 'area') geo = null
  if (el.name === 'cat' || el.name === 'mode') offerFields()
  if (el.name === 'cat') $('#specific').innerHTML = typeFields({ cat: el.value })
  if (el.form?.id === 'editor' && el.id !== 'files') rememberDraft()
  if (el.id === 'portrait-file' && el.files.length) {
    const form = el.form
    const status = form.querySelector('.photo-status')
    const button = form.querySelector('.primary')
    form.photoChanged = true
    button.disabled = true
    form.querySelector('.photo-controls').inert = true
    try {
      form.avatarSrc = await photo(el.files[0], 256)
      previewFace(form)
      status.textContent = ''
    } catch {
      status.textContent = 'Choose a JPG, PNG or WebP up to 12 MB.'
    } finally {
      el.value = ''
      button.disabled = false
      form.querySelector('.photo-controls').inert = false
    }
    return
  }
  if (el.id === 'files') {
    const form = el.form,
      err = form.querySelector('[role=alert]'),
      button = form.querySelector('.primary')
    try {
      err.textContent = ''
      button.disabled = true
      el.disabled = true
      if (files.length + el.files.length > 6) throw Error('Choose up to six photos.')
      const added = await Promise.all([...el.files].map((file) => photo(file)))
      if (el.isConnected) {
        files.push(...added)
        previews()
        rememberDraft()
      }
    } catch (e) {
      err.textContent = e.message
    } finally {
      el.value = ''
      el.disabled = false
      button.disabled = false
    }
  }
})
document.addEventListener('submit', async (e) => {
  if (e.target.id === 'teach-agent') return
  e.preventDefault()
  const form = e.target,
    d = Object.fromEntries(new FormData(form)),
    alert = form.querySelector('[role=alert]')
  if (form.id === 'search') {
    filters.q = d.q.trim()
    active = ''
    render()
    return
  }
  try {
    if (
      form.id === 'area' ||
      form.id === 'profile' ||
      (form.id === 'auth' && form.dataset.mode === 'register')
    ) {
      d.area = nameIndex.get(normalizeArea(d.area))
      if (!d.area) throw Error('Select a US city with its state, or use a five-digit ZIP area.')
    }
    if (form.id === 'wish-entry') {
      if (form.inert) return
      form.inert = true
      try {
        await wishesPanel('wish-save', form.dataset.index, d)
      } finally {
        form.inert = false
      }
      return
    }
    if (form.id.startsWith('community-')) return await communitySubmit(form, d)
    if (form.id === 'draft-terms') return await reviseDraft(form, d)
    if (form.id === 'quick-setup' || form.id.startsWith('agent-')) {
      alert.textContent = ''
      await saveAgent(form, d)
      return
    }
    if (form.id === 'cash') {
      const { id, title, price, area, method, desc } = get(form.dataset.id)
      const button = form.querySelector('.primary')
      button.disabled = true
      try {
        const result = await request({
          action: 'create',
          ids: [id],
          cash: +d.amount,
          ask: price,
          title,
          area,
          method,
          description: desc,
        })
        location.href = roomURL(result.id)
      } finally {
        button.disabled = false
      }
      return
    }
    if (form.id === 'auth') {
      const btn = form.querySelector('.primary')
      btn.disabled = true
      try {
        login(await request({ ...d, action: form.dataset.mode }))
        location.replace(
          location.pathname + '?joined=' + Date.now() + (form.dataset.mode === 'register' ? '#security' : ''),
        )
      } finally {
        btn.disabled = false
      }
      return
    }
    if (form.id === 'peer') {
      if (busy) throw Error('Finish the current negotiation before testing a peer.')
      const reply = $('#reply')
      reply.hidden = false
      reply.textContent = 'Loading peer…'
      try {
        const probe = form.dataset.probe === 'yes' && d.url === referenceURL
        delete form.dataset.probe
        reply.textContent = await inspect(d.url, probe)
      } catch (err) {
        reply.textContent = err.message
      }
      return
    }
    if (form.id === 'model') {
      if (busy) throw Error('Finish the current negotiation first.')
      setRouter(d.url, d.model, d.key)
      return protocol()
    }
    if (form.id === 'profile') {
      if (form.inert || form.querySelector('.primary').disabled) return
      alert.textContent = ''
      await saveProfile(form, d)
      return
    }
    if (form.id === 'editor') {
      if (form.inert || form.querySelector('.primary').disabled) return
      if (!d.title.trim() || !d.desc.trim()) throw Error('Add a title and description.')
      if (!files.length) throw Error('Add a listing photo or work sample.')
      if (d.mode === 'Cash only') {
        d.value = d.price
        d.floor = 0
        d.want = ''
      }
      if (+d.floor > +d.value) throw Error('Minimum value can’t exceed your estimate.')
      if (!checkListing(d, u.mine, editing)) return
      form.inert = true
      try {
        if (!editing) {
          await flushDraft()
          if (dirty)
            throw Error(
              'Could not sync your draft. Check your connection and retry. If another tab changed it, reload the saved copy before publishing.',
            )
        }
        const published = await uploadPhotos(files)
        const id = editing || crypto.randomUUID()
        const item = {
          ...d,
          ...(u.mine.find((p) => p.id === editing)?.site === 'littleagain' ? { site: 'littleagain' } : {}),
          id,
          owner: 0,
          price: d.price ? +d.price : null,
          value: +d.value,
          floor: +d.floor,
          want: d.want.trim() || 'Open to offers',
          photos: published,
        }
        for (const key of [
          'title',
          'desc',
          'specialty',
          'turnaround',
          'brand',
          'kind',
          'condition',
          'size',
          'url',
        ])
          if (typeof item[key] === 'string') item[key] = item[key].trim()
        if (service(item)) {
          item.experience = Number(item.experience)
          item.revisions = Number(item.revisions)
          item.url ||= ''
          item.specialty ||= ''
          item.turnaround ||= ''
        } else {
          for (const key of ['brand', 'condition', 'size', 'kind']) item[key] ||= ''
        }
        const prior = u.mine
        u.mine = [item, ...u.mine.filter((p) => p.id !== id)]
        const restart = u.sessions.find((s) => s.key === form.dataset.restart)
        if (!(await save())) {
          u.mine = prior
          return
        }
        for (const s of u.sessions) if (s.ids[0] === id && s.status === 'Review') markSession(s, 'Revised')
        if (!editing)
          try {
            await dropDraft()
          } catch {
            go('mine')
            return toast('Listing published. The private draft could not be removed.')
          }
        if (market.some((p) => p.sample && !p.demo))
          market.splice(0, market.length, ...market.filter((p) => !p.sample || p.demo))
        go('mine')
        if (restart) return start(id, restart.target)
        if (pendingTarget && !editing) {
          const target = pendingTarget
          pendingTarget = null
          return start(id, target)
        }
        return toast('Listing published.')
      } finally {
        form.inert = false
      }
    }
    if (form.id === 'area' || form.id === 'filters') {
      if (+d.max && +d.min > +d.max) throw Error('Minimum must be below maximum.')
      if (form.inert) return
      if (!d.nationwide && +d.radius !== u.searchRadius) {
        form.inert = true
        try {
          await store({ ...u, searchRadius: +d.radius })
          u.searchRadius = +d.radius
        } finally {
          form.inert = false
        }
      }
      if (form.elements.hideDemo) {
        hideDemo = !!d.hideDemo
        sessionStorage.setItem('bb-hide-demo', hideDemo ? 'yes' : 'no')
      }
      if (form.id === 'area') center = geo || (d.area === u.area ? null : d.area)
      else Object.assign(filters, { min: +d.min, max: +d.max, condition: d.condition, local: !!d.local })
      filters.nationwide = !!d.nationwide
      active = ''
      dlg.close()
      return render()
    }
    if (await save()) {
      dlg.close()
      render()
    }
  } catch (err) {
    alert.textContent = err.message
  }
})
dlg.addEventListener('cancel', (e) => {
  if ($('#editor')?.inert) e.preventDefault()
})
dlg.addEventListener('click', (e) => {
  if ($('#editor')?.inert) return
  if (e.target !== dlg) return
  const r = dlg.getBoundingClientRect()
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close()
})
render()

// Top-level module awaits can finish after pageshow. Always load the inbox once.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    syncRooms()
    checkAlerts()
  }
})
syncRooms()
checkAlerts()
if (signed) {
  readDraft()
    .then(() => {
      if (page === 'mine') render()
    })
    .catch(() => {})
  loadHistory()
  setInterval(() => checkAlerts(), 30000)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkAlerts()
  })
}
if (location.hash.startsWith('#listing-')) {
  const listing = market.find((p) => p.id === location.hash.slice(9))
  history.replaceState(null, '', location.pathname)
  if (listing) detail(listing)
  else toast('This listing is no longer available.')
}
if (location.hash === '#support') support()
window.addEventListener('focus', () => syncRooms())
if (location.hash === '#agent') signed ? go('agent') : auth()
if (signed && location.hash === '#trades') go('trades')
if (signed && location.hash === '#inbox') go('inbox')
if (location.hash === '#login') auth()
if (socialError) toast(socialError)
if (location.hash === '#how' || location.hash === '#about') go('how')
if (signed && location.hash === '#security') security()
if (location.search.startsWith('?joined=')) history.replaceState(null, '', location.pathname)

if (identity?.draft && location.hash !== '#support') profile()

function recover() {
  modal(
    'Recover your account',
    `<p>Used Google, Facebook or X? Sign in with that provider. For a username account, use the single-use code you saved in account settings.</p>
 <form id="community-recover">${field('handle', 'Username', '', 'required autocomplete="username" maxlength="24"')}
 ${field('code', 'Recovery code', '', 'type="password" required autocomplete="off" maxlength="40"')}
 ${field('password', 'New password', '', 'required minlength="10" maxlength="72" type="password" autocomplete="new-password"')}
 ${submit('Reset password')}</form><small>Without a saved recovery code we can’t verify a username account. We never ask for passwords or recovery codes in support.</small>`,
  )
}
function security(remove = false) {
  const pass = field(
    'current',
    'Current password',
    '',
    'required type="password" autocomplete="current-password" maxlength="72"',
  )
  if (remove)
    return modal(
      'Delete account',
      `<p>Deleting your account permanently removes your profile, photos, listings, reviews and messages. It closes ongoing exchanges for all participants. Other people keep their part of the trade history. Reports may be retained for safety.</p>
 <p>Finish any pending handoffs first. This cannot be undone.</p>
 <form id="community-deleteAccount">${field('handle', 'Type your username (' + esc(handle) + ')', '', 'required autocomplete="off"')}${identity ? '<small>Sign in again with your provider first if it has been more than ten minutes.</small>' : pass}
 ${field('confirm', 'Type DELETE to confirm', '', 'required pattern="DELETE" autocomplete="off"')}${submit('Permanently delete my account')}</form>`,
    )
  modal(
    'Account access',
    (identity
      ? '<p>Use ' +
        esc(identity.provider) +
        ' to sign in and recover access. Your provider manages your password.</p>'
      : `<h3>Recovery code</h3><p>Create a single-use code and keep it in your password manager. Generating a new code replaces any old one. There’s no email reset for username accounts.</p>
 <form id="community-recoveryCode">${pass}${submit('Generate a recovery code')}</form>`) +
      b('delete-account', 'Delete account', 'wide gap danger'),
  )
}
function support() {
  modal(
    'Contact BarterBot',
    `<p>Send a question or privacy request to the marketplace operator. Leave a reply address if you’d like a response.</p><form id="community-support">${select('reason', 'Topic', ['Support', 'Privacy', 'Safety'], 'Support')}${field('contact', 'Reply email (optional)', '', 'type="email" maxlength="254"')} ${detailBox()}${submit('Send to support')}</form>`,
  )
}
function detailBox() {
  return '<label>Details<textarea name="details" required maxlength="1200"></textarea></label><small>Do not include passwords, codes, addresses or payment information.</small>'
}
function reportListing(p) {
  modal(
    'Report listing',
    `<p>${esc(p.title)} · ${esc(p.name)}</p><form data-listing="${esc(p.id)}" id="community-reportListing">${select('reason', 'Reason', ['Spam', 'Safety', 'Misleading listing', 'Harassment', 'Review', 'Other'], 'Spam')}${detailBox()}<small>The operator receives your report privately. The owner won’t see it.</small>${submit('Submit report')}</form>`,
  )
}
async function reviews(p) {
  if (!signed) return auth()
  try {
    const rep = await request({ action: 'reputation', owner: p?.owner || 'me' })
    const back = dlg.className === 'session' && dlg.dataset.session
    modal(
      p ? 'Ratings & reviews' : 'My ratings & reviews',
      reputationPanel(p?.name || u.name, rep) +
        (p ? b('report:' + p.id, 'Report a review', 'outline wide gap') : '') +
        (p && back && u.sessions.some((t) => t.key === back)
          ? b('session:' + back, 'Back to proposal', 'wide gap')
          : ''),
    )
  } catch (e) {
    toast(e.message)
  }
}
async function communitySubmit(form, d) {
  const action = form.id.slice('community-'.length)
  if (form.inert) return
  form.inert = true
  try {
    if (action === 'reportListing') {
      d.listing = form.dataset.listing
      d.owner = get(d.listing).owner
    }
    if (action === 'recoveryCode') d.handle = handle
    const data = await request({ ...d, action })
    if (action === 'deleteAccount') {
      clearSession()
      location.replace('./')
      return
    }
    if (!form.isConnected) return
    if (action === 'recover') {
      auth()
      toast('Password updated. Sign in and make a new recovery code.')
      return
    }
    if (action === 'recoveryCode') {
      modal(
        'Save your recovery code',
        '<p>Store this code securely. It is shown only once and can reset the password for @' +
          esc(handle) +
          '.</p><code class="secret">' +
          esc(data.code) +
          '</code>' +
          b('close', 'I’ve saved my code', 'primary wide gap'),
      )
      return
    }
    modal(
      'Received',
      '<p>Your ' +
        (action === 'support' ? 'request' : 'report') +
        ' is in the operator’s private queue.</p>' +
        b('close', 'Done', 'primary wide'),
    )
  } finally {
    form.inert = false
  }
}
dlg.addEventListener('close', () => {
  if (!dlg.open && (dlg.querySelector('.secret') || dlg.querySelector('input[type="password"]')))
    dlg.replaceChildren()
})
