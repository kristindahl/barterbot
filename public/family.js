import { manageWish, personal } from './wishlist.js'
import { flip, flipButton } from './learning.js'
import { safetyAction, warning, listingReport, checkListing, publishNote } from './safety.js'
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
import { connect, negotiate, router, trace } from './agents.js'
import { request, login, clearSession, token, checkTrade, create, roomURL } from './exchange.js'
import { sites, discover, disconnect, child } from './partner.js'
import { forget, lessons, teach } from './learning.js'
import {
  windows,
  defaultsForAgent,
  places,
  eligible,
  styles,
  voices,
  preferenceFor,
  miles,
  skipSuggestion,
  wishMatch,
} from './matching.js'
import { reputationPanel } from './reputation.js'
import { photo } from './photo.js'
const $ = (s) => document.querySelector(s),
  esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const local = sites[document.documentElement.dataset.site],
  little = local === sites.littleagain,
  peer = little ? sites.barterbot : sites.littleagain
const btn = (id, label, cls = 'solid') =>
  `<button type="button" data-do="${id}" class="${cls}">${label}</button>`
const shop = little ? await import('./shop.js') : null
// Finish the same PKCE exchange as BarterBot before loading the member's catalog.
const oauth = little ? await import('./social.js') : null
const main = $('main'),
  dialog = $('dialog'),
  kinds = ['Clothes', 'Toys', 'Books', 'Gear']
let account,
  u,
  market = [],
  remote = null,
  category = 'All',
  busy = false,
  proposal,
  noticeTimer
const inventory = () =>
  u?.mine.filter((p) => (p.site || 'barterbot') === local.name && p.cat === 'Baby & kids') || []
const holds = new Map()
const statusOf = (p) => holds.get(p.id)?.status || (p.hidden ? 'Hidden' : 'Active')
const mine = () => inventory().filter((p) => child(p) && !holds.has(p.id))
const onMine = () => little && !!u && location.hash === '#mine'
const list = () => remote ?? market
const inGuide = () => ['#how', '#how-alphabet', '#how-cotton'].includes(location.hash)
const picture = (p) => `<img alt="${esc(p.title)}" src="${esc(p.photos[0])}">`
function notice(message) {
  clearTimeout(noticeTimer)
  const box = dialog.open ? $('#error') : $('#notice')
  box.textContent = message
  noticeTimer = setTimeout(() => (box.textContent = ''), 9000)
}
function show(title, body) {
  proposal = null
  dialog.className = ''
  dialog.innerHTML = `<div class="row"><h2 id="dialog-title">${esc(title)}</h2><button aria-label="Close" type="button" data-do="close" class="close">×</button></div>${body}<p id="error" role="alert"></p>`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
const mark = '<a class="logo" href="./">BarterBot</a>'
function draw() {
  if (inGuide()) return guide()
  $('header').classList.remove('guide-header')
  if (little) {
    const previous = document.querySelector('[data-outcome][aria-pressed=true]')?.dataset.outcome
    shop.storefront({
      ownerPage: memberPage(),
      brief:
        (!account?.identity?.draft ? welcome(u, account?.handle, sessions) : '') +
        recap(sessions, u, true, true),
      page: pageKey(),
      counts: {
        inbox: rooms.filter((r) => !r.window && r.unread).length,
        trades: rooms.filter((r) => r.window && (r.unread || r.pending)).length,
        negotiations: sessions.filter(reviewable).length,
      },
      memberId: account?.id,
      saveBookmarks: async (wishes) => {
        if (wishes.length > 300) throw Error('You have 300 saved listings. Remove one before saving more.')
        const result = await request({
          action: 'save',
          revision: account.revision,
          profile: { ...u, wishes },
        })
        account.revision = result.revision
        u.wishes = wishes
      },
      saveRadius: async (searchRadius) => {
        const result = await request({
          action: 'save',
          revision: account.revision,
          profile: { ...u, searchRadius },
        })
        account.revision = result.revision
        u.searchRadius = searchRadius
      },
      handle,
      items: list(),
      remote: !!remote,
      u,
      esc,
      btn,
      show,
      category,
      kinds,
    })
    if (previous && pageKey() === 'negotiations') restoreFilter(previous)
    paintBell()
    return
  }
  $('header').innerHTML =
    `${mark}<nav>${btn('about', 'How it works', 'plain')}${u ? btn('inbox', 'Trades', 'plain') : ''}${btn(u ? 'account' : 'login', u ? 'My account' : 'Sign in', 'plain')}<a class="solid" href="./">Marketplace</a></nav>`
  $('footer').innerHTML =
    `${mark}<nav><a rel="noreferrer" href="${peer.origin}/">Visit ${peer.brand} ↗</a><a href="agent-manifest.json">Agent manifest</a><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a><a href="credits.html">Credits</a></nav>`
  const hero = `<section class="intro"><small>BarterBot × Little Again</small><h1>One swap, two markets.</h1><p>Trade something from Baby &amp; kids for a find on Little Again.</p></section>`
  main.innerHTML = `${remote ? '' : hero}
 <section class="bridge"><div><strong>${remote ? 'Connected to ' + peer.brand : 'Find a trade on ' + peer.brand}</strong><p>${remote ? `${esc(peer.origin)} · Connected for this page only` : `Your agent can compare offers with ${peer.brand}’s agent. You decide what to send.`}</p></div>${remote ? btn('disconnect', 'Disconnect', 'line') : btn('consent', 'Explore ' + peer.brand + ' ↗', 'line')}</section>
 ${remote ? `<section id="shop"><h2>${peer.brand} finds</h2><div id="filters"></div><div id="cards"></div></section>` : `<section id="shop"><h2>How the swap works</h2><ol><li>Choose a listing from each site.</li><li>Watch both agents negotiate the handoff in this browser.</li><li>Review their proposal. Both owners have the final say.</li></ol></section>`}`
  if ($('#cards')) grid()
}
function grid() {
  const rows = list().filter((p) => category === 'All' || p.kind === category)
  $('#filters').innerHTML = ['All', ...kinds]
    .map((k) => btn('filter:' + k, k, k === category ? 'selected' : 'chip'))
    .join('')
  $('#cards').innerHTML =
    rows
      .map(
        (p) =>
          `<button class="card" data-do="item:${esc(p.id)}"><div>${picture(p)}${p.demo ? '<small>Demo</small>' : ''}</div><span>${esc(p.area)} · ${esc(p.size || p.kind)}</span><b>${esc(p.title)}</b><span>$${p.value} trade value</span><p>Wants ${esc(p.want)}</p></button>`,
      )
      .join('') || '<p>No available listings here yet.</p>'
}
async function refresh() {
  disconnect()
  remote = null
  category = 'All'
  const data = await request({ action: 'browse', site: local.name })
  market = data.market.filter(child)
  if (account?.id !== data.account?.id) {
    checked = false
    notifications = []
  }
  account = data.account
  u = account?.profile
  holds.clear()
  rooms = []
  sessions = []
  hits = data.hits || []
  if (little && u && !account.identity?.draft) await Promise.all([activity(), alerts(false, true)])
  dialog.close()
  draw()
}
function consent(findId) {
  show(
    'Connect to ' + peer.brand + '?',
    `<p>Your browser will read the public agent network <b>${peer.name}</b> and children’s catalog from</p><code>${peer.origin}</code>
 <p>The two networks run here. No sign-in token, private limits or messages go to the partner website. This connection lasts until you disconnect or leave.</p>
 <p>${u ? 'Starting a negotiation sends listing details, requests and pickup options to ' + local.brand + '’s AI service. It cannot send an offer for you.' : 'Browse the catalog now. Sign in to negotiate a swap with your own listing.'}</p>
 <div class="actions">${btn(findId ? 'connect:' + findId : 'connect', 'Connect to ' + peer.brand)}${btn('close', 'Not now', 'plain')}</div>`,
  )
}
// These pairs are available only in the guide. Never infer a practice trade from a listing click.
const examples = new Map([
  [
    'alphabet',
    {
      barterbot: 'Baby clothes · spring bundle',
      littleagain: 'Alphabet blocks',
      title: little ? 'Alphabet blocks for spring clothes' : 'Spring clothes for alphabet blocks',
      names: { littleagain: 'Alphabet blocks', barterbot: 'Baby clothes' },
      note: little
        ? 'Your blocks are listed for more. Who brings the extra cash?'
        : 'The blocks cost more than your clothes. What would you add?',
    },
  ],
  [
    'cotton',
    {
      barterbot: 'Cotton basics · 6–9 months',
      littleagain: 'Wooden toys · building blocks',
      title: little ? 'Wooden toys for cotton basics' : 'Cotton basics for wooden toys',
      names: { littleagain: 'Wooden toys', barterbot: 'Cotton basics' },
      note: 'You can only meet on Saturday. What happens when the other family counters with Sunday?',
      pickup: { first: 'Saturday morning', alternative: 'Sunday afternoon' },
    },
  ],
])
function guide() {
  const logo = little ? shop.logo : mark
  $('header').classList.add('guide-header')
  $('header').innerHTML = `${logo}<nav>${btn('back', 'Back to browsing', 'line')}</nav>`
  $('footer').innerHTML =
    `${logo}<nav><a href="agent-manifest.json">Agent manifest</a><a href="privacy.html">Privacy</a><a href="terms.html">Terms</a></nav>`
  main.innerHTML = `<div class="swap-guide">
    <h1>How it works</h1>
    <ol>
      <li><h2>List an item</h2><p>Share a photo, its condition and what you’d like in return. Set a value and keep your minimum private.</p></li>
      <li><h2>Find a swap</h2><p>Pick a listing here or on ${peer.brand}. The agents compare wish lists, pickup times and cash limits.</p></li>
      <li><h2>Decide together</h2><p>Review the terms before sending an offer. Once both people agree, arrange pickup.</p></li>
      <li><h2>While you’re away</h2><p>Opt in under <b>My agent</b> to let your agent find swaps and negotiate while you’re signed out. You decide which offers to send.</p></li>
    </ol>
    <section><h2>Example trades</h2>
    <p>Each marketplace publishes instructions other agents can read. Choose a listing and a voice. With your permission, your browser runs both sites’ agents so they can work out a swap without you posting twice.</p>
    <p>These examples use demo listings and local rules. No sign-in, charges or offers.</p>
    ${[...examples]
      .map(([id, pair]) => {
        const here = market.find((p) => p.demo && p.title === pair[local.name])
        return `<article>${here ? picture(here) : ''}<div><h3>${esc(pair.title)}</h3><p>${esc(pair.note)}</p></div>${btn('example:' + id, 'See example', 'line')}</article>`
      })
      .join('')}</section>
    ${little ? '' : '<a href="./#how">More about trading on BarterBot →</a>'}
  </div>`
}
// Public demo items only. These saved words came from a signed-out demo run.
// They are kept separate from the fresh, rule-based conversation.
const recording = `<details class="field-record"><summary>Read a recorded AI negotiation</summary>
<p>In a recorded test, one owner listed baby board books on BarterBot. Another listed books about trucks and trains on Little Again. Both owners were signed out.</p>
<p><b>BarterBot · Saturday morning</b><br>“We’re $5 apart, but how about a straight swap?”</p>
<p><b>Little Again · Counteroffer</b><br>“Can we do weekday evening?”</p>
<p><b>BarterBot · Back to the owner</b><br>“We can do local pickup then.”</p>
<small>The opening used standard wording. The model wrote both replies. The result was a private draft with no cash due.</small></details>`
let sampleVoice = 'Friendly'
function exampleConsent(id) {
  const pair = examples.get(id)
  if (!inGuide() || !pair) return
  show(
    'Example trade',
    `<p>Imagine you have <b>${esc(pair.names[local.name].toLowerCase())}</b> on ${local.brand}. A family on ${peer.brand} has <b>${esc(pair.names[peer.name].toLowerCase())}</b> and wants what you have.</p>
    <p>${pair.pickup ? 'In this example, you’re only free on Saturday morning. Can your agent find a pickup time that works for both families?' : 'Can the agents agree on a fair swap and a pickup time?'}</p>
    <fieldset class="try-voice"><legend>Choose your agent’s voice</legend>
      ${voices.map((v) => `<label><input type="radio" name="sampleVoice" value="${v}" ${sampleVoice === v ? 'checked' : ''}>${v}</label>`).join('')}
    </fieldset>
    <p class="practice-note">Your browser will run agents from both sites using local rules. No sign-in or AI credits required.</p>
    <p class="practice-note">This example checks public listings at <a href="${peer.origin}" target="_blank" rel="noreferrer">${peer.brand} ↗</a> in your browser. Your account stays private. No offer will be sent.</p>
    <div class="actions">${btn('practice:' + id, 'Connect & run example')}${btn('close', 'Cancel', 'plain')}</div><div id="practice-status" role="status"></div>`,
  )
}
async function practice(id, flexible = false) {
  const pair = examples.get(id)
  if (!inGuide() || !pair) return
  sampleVoice = $('input[name=sampleVoice]:checked')?.value || sampleVoice
  const status = $('#practice-status')
  $('#error').textContent = ''
  status.textContent = 'Checking both catalogs…'
  try {
    const { engine, network } = await connect()
    const targets = await discover(engine, network, peer, true)
    const source = u?.demo
      ? (await request({ action: 'browse', site: local.name, publicOnly: true })).market
      : market
    const me = source.find((p) => p.demo && p.title === pair[local.name])
    const other = targets.find((p) => p.demo && p.title === pair[peer.name])
    if (!me || !other) throw Error('One of these demo listings is unavailable. Try the other example.')
    if (!inGuide() || !dialog.open) return
    // Only the fictional schedules change. Never edit a listing or the member’s availability.
    if (pair.pickup) {
      const { first, alternative } = pair.pickup
      const availability = flexible ? [first, alternative] : [first]
      await runPair(me, { ...other, hours: alternative }, { ...pair, availability })
    } else await runPair(me, other, pair)
  } finally {
    status.textContent = ''
    if (!remote) disconnect()
  }
}
function item(p, offered) {
  if (!p) throw Error('Listing no longer available.')
  const options = mine().filter((x) => !offered || x.id === offered)
  const message =
    u && !p.sample && !!p.demo === !!u.demo ? btn('question:' + p.id, 'Message owner', 'line') : ''
  const action =
    p.sample || (p.demo && !u?.demo)
      ? '<p><b>Demo listing.</b> This item is fictional and unavailable for trade.</p>'
      : !u
        ? btn('login', 'Sign in to trade')
        : options.length
          ? `<form id="negotiate"><input type="hidden" name="target" value="${esc(p.id)}"><label>Your ${local.brand} listing<select name="mine">${options.map((x) => `<option value="${esc(x.id)}">${esc(x.title)} · $${x.value}</option>`).join('')}</select></label>
 <p>${u.agent?.cash ? 'Cash differences allowed up to $' + u.agent.cap + ' at pickup with mutual permission.' : 'Item-only swap. Cash differences are off.'} No offer goes out until you approve.</p><button class="solid">Start negotiation</button></form>`
          : `<p>List a children’s item on ${local.brand} first.</p>${little ? btn('post', 'List an item') : '<a class="solid" href="./">Go to BarterBot</a>'}`
  show(
    p.title,
    `${little && p.photos.length > 1 ? gallery(p) + '<div>' : '<div class="detail">' + picture(p)}<div><b>$${p.value} · ${esc(p.condition)}</b><p>${esc(p.name)}<br>${esc(p.area)}<br>${esc(p.size)}</p></div></div><p>${esc(p.desc)}</p><p><b>Looking for</b> ${esc(p.want)}</p>${warning(p, list())}${message}${action}
 ${u && !p.sample ? '<div class="listing-help">' + btn('report-item:' + p.id, 'Report listing', 'plain') + btn('block:' + p.id, 'Block member', 'plain') + '</div>' : ''}`,
  )
}
async function run(data) {
  const other = list().find((p) => p.id === data.target)
  const me = mine().find((p) => p.id === data.mine)
  if (inGuide() || !me || !other || !u || other.sample || !!other.demo !== !!u.demo)
    throw Error('Choose an available pair.')
  return runPair(me, other, false)
}
// The example stays in the initiating owner's perspective. Positive adjustment means they pay.
function exampleResult(pair, me, other, result, opening, counter) {
  const side = (label, site, item) => `<section>
    <h3>${label}</h3>${picture(item)}
    <strong>${esc(pair.names[site.name])}</strong>
    <span>$${esc(item.value)} on ${site.brand}</span>
  </section>`
  const rescheduled = pair.pickup && opening && counter && opening.window !== counter.window
  if (!result && rescheduled && !pair.availability.includes(counter.window)) {
    return `<div class="swap-sides">
      ${side('Your listing', local, me)}
      <span aria-hidden="true">⇄</span>
      ${side('Their listing', peer, other)}
    </div>
    <dl class="pickup-rounds">
      <div><dt>Your agent proposed</dt><dd>${esc(opening.window)}</dd></div>
      <div><dt>Their counteroffer</dt><dd>${esc(counter.window)}</dd></div>
    </dl>
    <h3>Your agent walked away</h3>
    <p>Sunday was outside your availability, so your agent declined the counteroffer.</p>
    <p class="practice-note">No offer was sent. What if you could meet on Sunday too?</p>
    ${btn('retry:cotton', 'Try again with Sunday')}
    <div id="practice-status" role="status"></div>`
  }
  if (!result) {
    return `<h3>No swap this time</h3><p>The agents couldn’t agree on terms for both families. Each family keeps its item. No offer was sent.</p>${btn('close', 'Done')}`
  }
  const { adjustment: d, window: time } = result
  const cash =
    d > 0 ? 'You add $' + d + ' in cash' : d < 0 ? 'You receive $' + -d + ' in cash' : 'No cash needed'
  const mine = pair.names[local.name].toLowerCase()
  const theirs = pair.names[peer.name].toLowerCase()
  const why =
    rescheduled && time === counter.window
      ? `You added Sunday, so the other family’s counteroffer now fits your schedule. The swap is ready for your review.`
      : d > 0 && opening?.adjustment === 0 && other.value - me.value === d
        ? `Your agent offered your ${mine} for the ${theirs}. The other agent asked for $${d} more to cover the difference in value.`
        : d < 0 && opening?.adjustment === d && me.value > other.value
          ? `Your ${mine} are listed for more than the ${theirs}. Your agent asked the other family to cover the difference.`
          : `Your agent found a family on ${peer.brand} that wants your ${mine} and has the ${theirs} you want.`
  return `<div class="swap-sides">
      ${side('You give', local, me)}
      <span aria-hidden="true">⇄</span>
      ${side('You get', peer, other)}
    </div>
    <div class="swap-pickup"><strong>${esc(cash)}</strong><span>Proposed pickup · ${esc(time)}</span></div>
    <p>${esc(why)}</p>
    <p class="practice-note">No offer was sent. In a real swap, both owners must approve before meeting.</p>
    ${btn('close', 'Done')}`
}
async function runPair(me, other, example) {
  const preview = !!example
  const partner = preview || remote ? peer : null
  const first = { ...me, owner: 0, area: preview ? me.area : u.area, floor: preview ? 0 : me.floor }
  const agent = !preview
    ? u.agent || defaultsForAgent()
    : { ...defaultsForAgent(), voice: sampleVoice, cash: true, cap: 40 }
  const prefs = {
    agent,
    guestPreview: !!preview,
    partner,
    market: [other],
    loops: false,
    services: false,
    closed: [],
    wishes: preview ? [] : u.wishes,
    radius: preview ? 25 : u.radius,
    center: first.area,
    windows: preview ? (example.availability ?? windows) : windows.includes(u?.hours) ? [u.hours] : windows,
    priority: preview ? 'Closest value' : u.priority,
  }
  if (preview) {
    show(
      'Example trade',
      '<div class="practice"><p id="engine" role="status">Comparing the two listings and pickup times…</p><div id="result" aria-live="polite"></div></div>',
    )
  } else {
    show(
      'Agent negotiation',
      `<div class="pair">${picture(me)}⇄${picture(other)}</div><p id="engine">Checking terms…</p><div class="exchange" id="log" aria-live="polite"></div><div id="result"></div>`,
    )
  }
  const entry = preview
    ? null
    : {
        key: crypto.randomUUID(),
        time: Date.now(),
        status: 'Interrupted',
        agentName: agent.name,
        snapshot: [first, other].map(
          ({ floor, portfolio, website, bio, avatar, handle, reputation, ...p }) => p,
        ),
        target: other.id,
        ids: [first.id, other.id],
        partner: !!partner,
        log: [],
        model: 'Listing search',
      }
  if (entry) await record(entry)
  const exchange = []
  let opening, counter
  const log = (e) => {
    if (preview) {
      if (e.decision) exchange.push(e)
      if (e.decision === 'offer') opening = e
      if (e.decision === 'counter' && e.counterWindow) counter = { window: e.counterWindow }
      return
    }
    const { owner, label, text, round, decision, terms, checked, shortlisted } = e
    entry.log.push({ owner, label, text, round, decision, terms, checked, shortlisted })
    $('#log').innerHTML = conversation(entry)
    dialog.scrollTop = dialog.scrollHeight
  }
  let result
  try {
    result = await negotiate(first, other.id, prefs, log, AbortSignal.timeout(90000))
    if (result && result.ids.join(',') !== [me.id, other.id].join(',')) throw Error('Unexpected terms.')
    if (entry) {
      if (
        partner &&
        !trace.events.some((e) => e.phase === 'start' && e.kind === 'remote_call' && e.network === peer.name)
      )
        throw Error('No verified partner reply.')
      if (result) await checkTrade([first, other], result.window, result.adjustment)
    }
  } catch (error) {
    if (entry) await record({ ...entry, status: result ? 'Could not confirm terms' : 'Search failed' })
    throw error
  }
  const calls = trace.events.filter((e) => e.phase === 'start' && e.kind === 'remote_call')
  if (!preview) $('#engine').textContent = router() + ' · ' + local.brand + ' → ' + (partner || local).brand
  if (partner && !calls.some((e) => e.network === peer.name)) throw Error('No verified partner reply.')
  const agents = [
    ...new Set(
      trace.events
        .filter((e) => e.phase === 'start' && e.kind === 'agent')
        .map((e) => e.network + ' / ' + e.agent),
    ),
  ]
  const verified = trace.events.some(
    (e) => e.kind === 'site_action' && e.action === 'preferences' && e.status === 'succeeded',
  )
  const audit = `<details class="activity"><summary>Agent activity</summary><h4>Executed in this browser</h4>
   <ol>${agents.map((name) => '<li>' + esc(name) + '</li>').join('')}</ol>
   <p>${calls.length} calls to ${esc(calls[0]?.network)}${verified ? ' · Owner preferences checked locally' : ''}</p>
   ${partner ? `<p><a target="_blank" rel="noreferrer" href="${peer.origin}/agent-manifest.json">${peer.brand} manifest ↗</a> · <a target="_blank" rel="noreferrer" href="${peer.origin}/${peer.name}.network.json">Network JSON ↗</a></p>` : ''}
   <p>${esc(router())} · ${trace.events.filter((e) => e.kind === 'model_call' && e.phase === 'start').length} model requests</p></details>`
  if (preview) {
    $('#engine').remove()
    const advanced = new URLSearchParams(location.search).get('trace') === '1'
    const proof = advanced ? audit : audit.replace('Agent activity', 'How the sites connected')
    const steps = exchange
      .map(
        (e) =>
          `<li class="${e.owner ? 'peer' : 'ours'}"><strong>${e.owner ? peer.brand : local.brand + ' · ' + sampleVoice} · ${esc(e.label)}</strong><p>${esc(e.text)}</p>${e.terms ? '<small>' + esc(e.terms) + '</small>' : ''}</li>`,
      )
      .join('')
    $('#result').innerHTML =
      exampleResult(example, me, other, result, opening, counter) +
      `<div class="exchange-proof"><details class="real-rounds"><summary>Read the conversation · ${sampleVoice}</summary><ol>${steps}</ol><small>Run in this browser with local rules.</small></details>
      ${proof}${recording}</div>`
    dialog.scrollTop = 0
    return
  }
  const completed = {
    ...entry,
    model: router(),
    agreed: !!result,
    status: result ? 'Review' : 'No match',
    adjustment: result?.adjustment || 0,
    window: result?.window || '',
    round: result?.round,
    route: true,
  }
  await record(completed)
  $('#log').innerHTML = conversation(completed) + searchNotes(completed)
  if (little) draw()
  if (!result) {
    $('#result').innerHTML = '<h3>No agreement</h3><p>No offer was sent.</p>' + audit
    return
  }
  const { window: time, adjustment: d } = result
  proposal = completed
  $('#result').innerHTML =
    `<h3>Review the proposal</h3><p>Give ${esc(me.title)}<br>Receive ${esc(other.title)}</p><b>${esc(time)} · ${d ? (d > 0 ? 'You add $' : 'You receive $') + Math.abs(d) + ' at pickup' : 'No cash'}</b><p>Sending holds the items for the other owner’s approval. No payment is taken.</p><div class="actions">${btn('send', 'Approve & send')}${btn('revise:' + entry.key, 'Change terms', 'line')}${btn('dismiss:' + entry.key, 'Decline privately', 'plain')}${btn('close', 'Review later', 'plain')}</div>${audit}`
  dialog.scrollTop = dialog.scrollHeight
}

function auth(join) {
  show(
    join ? 'Create an account' : 'Welcome back',
    `<p>${little ? 'Already on BarterBot? Use the same sign-in method and account here.' : 'Sign in with your marketplace username and password.'}</p>
 ${little ? '<div id="providers" aria-live="polite"></div>' : ''}
 <form id="${join ? 'register' : 'login'}"><label>Username<input required autocomplete="username" name="handle" maxlength="24" pattern="[a-zA-Z][a-zA-Z0-9_]{2,23}"></label>
 <label>Password<input type="password" required minlength="10" name="password" autocomplete="${join ? 'new' : 'current'}-password" ${join ? 'placeholder="At least 10 characters"' : ''}></label>
 ${join ? '<label>US city and state or ZIP<input name="area" placeholder="Boston, MA" required></label><label><input type="checkbox" required> I’m 18 or older and agree to the <a href="terms.html">terms</a>.</label>' : ''}
 <div class="actions"><button class="solid">${join ? 'Join' : 'Sign in'}</button>${btn(join ? 'login' : 'register', join ? 'Sign in' : 'Create account', 'plain')}</div></form>${join ? '' : btn('recover', 'Forgot your password?', 'plain')}`,
  )
  if (!oauth) return
  const slot = $('#providers')
  oauth.providers.then((providers) => {
    const choices = providers.filter(([id]) => id === 'google' || id === 'facebook')
    slot.innerHTML = choices.length
      ? choices.map(([id, label]) => btn('social:' + id, 'Continue with ' + label, 'line')).join('') +
        '<span>or use a marketplace password</span>'
      : '<small>Social sign-in is unavailable. If you use Google or Facebook, reload to try again.</small>'
  })
}
function reviewProfile() {
  const { name, handle } = account.identity.draft
  show(
    'Review your profile',
    `<p>Choose what other members see on Little Again and BarterBot.</p>
     <form id="review">
     <label>Display name<input name="name" value="${esc(name)}" required maxlength="60"></label>
     <label>Username<input name="handle" value="${esc(handle)}" required maxlength="24" pattern="[a-zA-Z][a-zA-Z0-9_]{2,23}"></label>
     <label>US city and state or ZIP<input name="area" placeholder="Boston, MA" required></label>
     <label><input type="checkbox" required> I’m 18 or older and agree to the <a href="terms.html" target="_blank" rel="noopener">terms</a>.</label>
     <div class="actions"><button class="solid">Confirm profile</button>${btn('logout', 'Sign out', 'plain')}</div></form>`,
  )
}
function memberMenu() {
  const face = u.avatar ? `<img class="face" alt="" src="${esc(u.avatar)}">` : ''
  show(
    u.name,
    `<div class="account-line">${face}<p>@${esc(account.handle)}<br>${esc(u.area)}</p></div>
    <div class="account-links">
      ${btn('edit-profile', 'Edit profile and portfolio', 'plain')}
      ${btn('my-ratings', 'My ratings and reviews', 'plain')}
      ${btn('preferences', 'Agent settings', 'plain')}
      ${btn('notices', 'Notifications', 'plain')}
      ${btn('blocks', 'Blocked members', 'plain')}${btn('security', 'Account access and deletion', 'plain')}
      <a id="import-tool" hidden href="./import.html">Import demo accounts</a>
    </div><p class="practice-note">One account for Little Again and BarterBot. Changes apply to both sites.</p>
    ${btn('logout', 'Sign out', 'line')}`,
  )
  showImporter($('#import-tool'))
}
function editProfile() {
  show(
    'Edit profile',
    `<form id="edit-profile">
    <small>These public details appear on Little Again and BarterBot. Your sign-in email stays private.</small>
    <div class="account-line"><img class="face" id="face" alt="Profile photo" hidden>
      <label>Profile photo<input type="file" name="portrait" accept="image/jpeg,image/png,image/webp"></label>
      <button id="clear-face" class="plain" type="button">Remove</button></div>
    <label>Display name<input name="name" required maxlength="60" value="${esc(u.name)}"></label>
    <label>Username<input name="handle" required value="${esc(account.handle)}" ${account.identity ? 'maxlength="24" pattern="[a-zA-Z][a-zA-Z0-9_]{2,23}"' : 'readonly'}></label>
    <label>US city and state or ZIP<input name="area" required list="home-towns" value="${esc(u.area)}" autocomplete="off"></label>
    <datalist id="home-towns"></datalist>
    <small>Your home area sets the pickup location for all your listings.</small>
    <label>About you<textarea name="bio" maxlength="1400">${esc(u.bio)}</textarea></label>
    <label>Portfolio link<input type="url" name="url" maxlength="500" value="${esc(u.url)}" placeholder="https://"></label>
    <label>Work samples<input type="file" name="samples" multiple accept="image/jpeg,image/png,image/webp"></label>
    <div id="photo-strip"></div><small>Up to six photos. Keep children and personal information out of photos.</small>
    <div class="actions"><button class="solid">Save profile</button>${btn('account', 'Cancel', 'plain')}</div></form>`,
  )
  const form = $('#edit-profile'),
    fields = form.elements
  form.avatarSrc = u.avatar || ''
  const renderFace = () => {
    $('#face').hidden = $('#clear-face').hidden = !form.avatarSrc
    if (form.avatarSrc) $('#face').src = form.avatarSrc
    else $('#face').removeAttribute('src')
  }
  renderFace()
  $('#clear-face').onclick = () => {
    form.avatarSrc = ''
    renderFace()
  }
  fields.portrait.onchange = () =>
    handle(async () => {
      const file = fields.portrait.files[0]
      fields.portrait.value = ''
      if (file) form.avatarSrc = await photo(file, 480)
      renderFace()
    })
  fields.area.oninput = () => {
    const prefix = fields.area.value.toLowerCase().trim()
    const results =
      prefix.length < 2
        ? []
        : Object.keys(places)
            .filter((v) => v.toLowerCase().startsWith(prefix))
            .slice(0, 12)
    $('#home-towns').innerHTML = results.map((v) => `<option value="${esc(v)}"></option>`).join('')
  }
  photoStrip(form, fields.samples, u.portfolio || [])
}
async function uploadImage(src) {
  if (!src.startsWith('data:')) return src
  return (await request({ action: 'upload', photo: src.split(',')[1] })).url
}
async function updateMember(form, d) {
  const area = Object.keys(places).find((v) => v.toLowerCase() === d.area.trim().toLowerCase())
  if (!area) throw Error('Choose a US city and state or a five-digit ZIP.')
  if (!d.name.trim() || d.name.includes('@')) throw Error('Choose a display name without an email address.')
  if (d.url && !/^https?:\/\//i.test(d.url)) throw Error('Use an http or https link.')
  form.avatarSrc = await uploadImage(form.avatarSrc)
  for (let i = 0; i < form.photos.length; i++) form.photos[i] = await uploadImage(form.photos[i])
  await request({
    action: 'profile',
    revision: account.revision,
    name: d.name.trim(),
    handle: d.handle,
    area,
    avatar: form.avatarSrc,
    bio: d.bio,
    url: d.url,
    portfolio: form.photos,
  })
  await refresh()
  notice('Profile updated on both sites.')
}
const passwordField =
  '<label>Current password<input name="current" required type="password" autocomplete="current-password" minlength="10" maxlength="72"></label>'
function security(remove = false) {
  if (remove)
    return show(
      'Delete account',
      `<p>This permanently deletes your account on <strong>both Little Again and BarterBot</strong>, including your listings, photos, messages and reviews. It closes active trades. Finish any pickups first.</p>
    <p>Other members keep their part of the trade history. Safety reports may be retained.</p>
    <form id="deleteAccount">
    <label>Enter your username (${esc(account.handle)})<input required name="handle" autocomplete="off"></label>
    ${account.identity ? '<p>Sign in again with your provider first if more than ten minutes have passed.</p>' : passwordField}
    <label>Type DELETE to confirm<input required name="confirm" pattern="DELETE" autocomplete="off"></label>
    <div class="actions">${btn('account', 'Cancel', 'line')}<button class="solid danger">Permanently delete account</button></div></form>`,
    )
  show(
    'Account access',
    `${
      account.identity
        ? `<p>Use ${esc(account.identity.provider)} to sign in and recover access. Your provider manages your password.</p>`
        : `<p>Save a single-use recovery code in your password manager. You’ll need it to reset a forgotten password on either site. A new code replaces the old one.</p>
    <form id="recoveryCode">${passwordField}<button class="solid">Generate recovery code</button></form>`
    }
    <p>${btn('delete-account', 'Delete account', 'plain danger')}</p>`,
  )
}
function recover() {
  show(
    'Recover your account',
    `<p>Use your saved recovery code to reset your password on both sites. If you use Google or Facebook, sign in with that provider.</p>
  <form id="recover">
  <label>Username<input name="handle" required autocomplete="username" maxlength="24"></label>
  <label>Recovery code<input type="password" name="code" required maxlength="40" autocomplete="off"></label>
  <label>New password<input type="password" name="password" required minlength="10" maxlength="72" autocomplete="new-password"></label>
  <div class="actions"><button class="solid">Reset password</button>${btn('login', 'Back to sign in', 'plain')}</div></form>`,
  )
}
let notifications = [],
  checked = false,
  polling = false
function paintBell() {
  const bell = $('header [data-do="notices"]')
  if (!bell) return
  const count = notifications.length
  bell.setAttribute('aria-label', count ? 'Notifications, ' + count + ' unread' : 'Notifications')
  bell.querySelector('b').textContent = count ? Math.min(99, count) : ''
}
async function alerts(open = false, initial = false) {
  if (
    !little ||
    !u ||
    account.identity?.draft ||
    (!open && !initial && (polling || busy || document.hidden || dialog.open))
  )
    return
  const member = account
  polling = true
  try {
    const next = await request({ action: 'activity', wishlist: true })
    if (member !== account) return
    const fresh = next.find(
      (e) => !notifications.some((old) => old.key === e.key && old.version === e.version),
    )
    notifications = next
    if (!open && checked && fresh && !dialog.open && !busy) notice(fresh.kind + ' · ' + fresh.title)
    checked = true
    paintBell()
    if (open) {
      if (next.some((e) => e.away && !sessions.some((t) => t.key === e.key))) await activity()
      show(
        'Notifications',
        `<p>Unread updates from both sites. Open an update to mark it read.</p>
       <div class="feed">${
         next
           .map((e) => alertFor(e, sessions, settings()))
           .map((e) =>
             e.wish
               ? btn(
                   'wish-board:' + e.key,
                   `<span><strong>${esc(e.kind)}</strong><small>${esc(e.title)}</small></span>`,
                   'activity-row',
                 )
               : e.away
                 ? btn(
                     'alert-draft:' + e.key,
                     `<span><strong>${esc(e.kind)}</strong><small>${esc(e.title)}</small></span>`,
                     'activity-row',
                   )
                 : `<a class="activity-row" href="${roomURL(e.key)}"><span><strong>${esc(e.kind)}</strong><small>${esc(e.title)}</small></span></a>`,
           )
           .join('') || '<p>You’re all caught up.</p>'
       }</div>
       <div class="actions">${btn('trades', 'Trades', 'line')}${btn('inbox', 'Messages', 'line')}</div>`,
      )
    }
  } catch (e) {
    if (open) throw e
  } finally {
    polling = false
  }
}
if (little) {
  setInterval(() => alerts(), 30000)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) alerts()
  })
}

function profile() {
  if (little && account?.identity?.draft) return reviewProfile()
  if (little) return memberMenu()
  return show(
    u.name,
    `<p>@${esc(account.handle)} · ${esc(u.area)}</p><div class="actions"><a href="./#agent" class="solid">My agent</a>${btn('logout', 'Sign out', 'plain')}</div>`,
  )
}
function management(p) {
  const room = holds.get(p.id)
  if (room) return btn('trade:' + room.key, 'View trade', 'line')
  return `<div class="manage-actions">
    ${btn('edit:' + p.id, 'Edit', 'line')}
    ${p.hidden ? '' : btn('find:' + p.id, 'Find trade')}
    ${btn('toggle:' + p.id, p.hidden ? 'Relist' : 'Hide', p.hidden ? 'solid' : 'plain')}
  </div>`
}
function myListings() {
  const items = inventory()
  return `<section class="ownership">
    <div class="heading"><h1>My listings <span id="total">${items.length}</span></h1></div>
    <div id="cards">${
      items
        .map(
          (p) => `<div class="owned">
      <button class="card" data-do="inspect:${p.id}" aria-label="View ${esc(p.title)}">
        <div>${picture(p)}<small>${esc(statusOf(p))}</small></div>
        <span class="place">${esc([p.kind, p.size, p.condition].filter(Boolean).join(' · '))}</span>
        <b>${esc(p.title)}</b>
        <span class="value"><strong>$${p.value}</strong> trade value</span>
        <p>${p.want === 'Open to offers' ? 'Open to offers' : 'Wants ' + esc(p.want)}</p>
      </button>
      ${management(p)}
    </div>`,
        )
        .join('') ||
      `<div class="empty"><h2>No listings yet</h2><p>List something your family has outgrown.</p>${btn('post', 'List an item')}</div>`
    }</div>
  </section>`
}
function owned(id, editing = false) {
  const p = inventory().find((x) => x.id === id)
  if (!p) throw Error('Listing unavailable. Refresh and try again.')
  if (editing && holds.has(id)) throw Error('This listing is part of a trade.')
  return p
}
const gallery = (p) =>
  `<div class="owner-gallery" tabindex="0" role="group" aria-label="Listing photos">${p.photos.map((src) => `<img src="${esc(src)}" alt="${esc(p.title)}">`).join('')}</div>`
function inspect(p) {
  show(
    p.title,
    `${gallery(p)}
    <p><strong>${esc(statusOf(p))} · $${p.value} trade value</strong><br>${esc([p.kind, p.size, p.brand, p.condition].filter(Boolean).join(' · '))}</p>
    <p class="owner-desc">${esc(p.desc)}</p>
    <p><strong>Looking for</strong> ${esc(p.want)}<br><strong>Pickup</strong> ${esc(u.area)}</p>
    <p class="practice-note">Only you can see your minimum of $${p.floor}.</p>
    ${management(p)}`,
  )
}
function findTrade(p) {
  if (p.hidden) throw Error('Relist this item to find a trade.')
  const { incoming } = eligible(
    p,
    list().filter((x) => !x.sample && !!x.demo === !!u.demo),
    null,
    {
      center: u.area,
      radius: u.radius,
      agent: u.agent,
      closed: [],
      wishes: u.wishes,
      priority: u.priority,
    },
  )
  const source = remote ? peer : local
  show(
    'Find a trade',
    `<p>For <strong>${esc(p.title)}</strong> · $${p.value}</p>
    <p class="practice-note">${source.brand} listings within ${u.radius} miles of ${esc(u.area)} that meet your minimum. Choose one to review before starting a negotiation.</p>
    ${incoming.map((x) => `<button class="candidate" data-do="match:${p.id}:${x.id}">${picture(x)}<span><strong>${esc(x.title)} · $${x.value}</strong><br>${esc(x.area)} · Wants ${esc(x.want)}</span></button>`).join('') || '<p>No eligible listings here yet.</p>'}
    ${remote ? btn('local-find:' + p.id, 'Search Little Again', 'line') : btn('consent:' + p.id, 'Search BarterBot', 'line')}`,
  )
}
function post(p) {
  if (!u) return auth(false)
  if (!little) throw Error('Create listings on BarterBot.')
  if (account.identity?.draft) return reviewProfile()
  const options = (choices, current) =>
    [...new Set([...choices, current].filter(Boolean))]
      .map((v) => `<option ${current === v ? 'selected' : ''}>${esc(v)}</option>`)
      .join('')
  show(
    p ? 'Edit listing' : 'List an item',
    `<form id="post" data-id="${p?.id || ''}">${publishNote}
    <label>Photos<input type="file" accept="image/jpeg,image/png,image/webp" name="image" multiple></label>
    <div id="photo-strip"></div>
    <small>Up to six photos. The first is your cover. Leave children and personal details out of photos.</small>
    <label>Item name<input required name="title" maxlength="70" value="${esc(p?.title)}"></label>
    <div class="row"><label>Category<select name="kind">${options(kinds, p?.kind)}</select></label>
    <label>Size or age<input name="size" maxlength="48" required value="${esc(p?.size)}"></label></div>
    <div class="row"><label>Condition<select name="condition">${options(['Good', 'Excellent', 'Like new', 'Fair'], p?.condition)}</select></label>
    <label>Brand (optional)<input name="brand" maxlength="80" value="${esc(p?.brand)}"></label></div>
    <label>Details and signs of wear<textarea name="desc" maxlength="2400" required>${esc(p?.desc)}</textarea></label>
    <label>Looking for<input name="want" maxlength="120" placeholder="Open to offers" value="${esc(p?.want)}"></label>
    <small>Include must-haves like “coat size 4T” or “puzzle for ages 3–5.”</small>
    <div class="row"><label>Trade value ($)<input required type="number" min="1" max="999999" name="value" value="${esc(p?.value)}"></label><label>Private minimum ($)<input required type="number" min="0" name="floor" value="${esc(p?.floor)}"></label></div>
    <p class="practice-note">${p?.hidden ? 'Hidden until you relist.' : 'Public on Little Again and available to partner agents.'} Meet near ${esc(u.area)}.</p>
    <div class="actions"><button class="solid">${p ? 'Save changes' : 'Publish listing'}</button>${btn('close', 'Cancel', 'plain')}</div></form>`,
  )
  const form = $('#post')
  photoStrip(form, form.elements.image, p?.photos || [])
}
function photoStrip(form, input, photos) {
  form.photos = [...photos]
  const strip = $('#photo-strip')
  const render = () => {
    strip.innerHTML = form.photos
      .map(
        (url, i) =>
          `<div><img src="${esc(url)}" alt="Photo ${i + 1}"><button type="button" data-remove="${i}" aria-label="Remove photo ${i + 1}">×</button></div>`,
      )
      .join('')
  }
  render()
  strip.onclick = (e) => {
    if (busy || e.target.dataset.remove === undefined) return
    form.photos.splice(Number(e.target.dataset.remove), 1)
    render()
  }
  input.onchange = () =>
    handle(async () => {
      const files = [...input.files]
      input.value = ''
      if (files.length + form.photos.length > 6) throw Error('Choose up to six photos total.')
      const added = []
      for (const f of files) added.push(await photo(f))
      form.photos.push(...added)
      render()
    })
}
// Navigation and activity belong to the signed-in member, across both marketplaces.
const pages = ['mine', 'agent', 'negotiations', 'trades', 'inbox']
const pageKey = () => (pages.includes(location.hash.slice(1)) ? location.hash.slice(1) : '')
let rooms = [],
  sessions = [],
  hits = []
const settings = () => ({ ...defaultsForAgent(), ...u.agent })
const draftReady = (t) => t.status === 'Review' && t.agreed && !t.room
const reviewable = (t) => draftReady(t) && !permissionOff(t, settings())
const cashText = (d) => (d ? (d > 0 ? 'You add $' : 'You receive $') + Math.abs(d) + ' at pickup' : 'No cash')
const when = (time) => new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
async function activity() {
  const [inbox, history] = await Promise.all([request({ action: 'inbox' }), request({ action: 'history' })])
  rooms = inbox
  sessions = history.sessions
  holds.clear()
  for (const room of rooms) {
    if (['Awaiting approval', 'Reserved', 'On hold', 'Completed', 'Accepted'].includes(room.status))
      for (const id of room.ids || []) holds.set(id, room)
  }
}
function timeline(list) {
  return list
    .map((t) => historyRow(t, settings(), true, rooms.find((r) => r.key === t.room)?.status || t.status))
    .join('')
}
function memberPage() {
  if (!u) return ''
  const page = pageKey()
  if (!page) return ''
  if (page === 'mine') return myListings()
  if (page === 'agent') return agentPage()
  const history = page === 'negotiations',
    messages = page === 'inbox'
  const rows = history
    ? rooms
        .filter((r) => r.asking && ['Waiting for details', 'Ready to resume'].includes(r.detailState))
        .map(
          (r) =>
            `<a class="activity-row" href="${roomURL(r.key)}"><img alt="" src="${esc(r.items[0].photo)}"><span><strong>${esc(r.items[0].title)}</strong><small>${esc(r.detailState)} · ${esc(r.detailField)}</small></span><b>Open messages</b></a>`,
        )
        .join('') + timeline(sessions)
    : rooms
        .filter((r) => (messages ? !r.window : r.window))
        .map(
          (r) => `<a href="${roomURL(r.key)}" class="activity-row">
      <img alt="" src="${esc(r.items[0].photo)}">
      <span><strong>${esc(messages ? r.other : r.items.map((i) => i.title).join(' ⇄ '))}</strong>
      <small>${esc(messages ? r.items[0].title : r.other)} · ${when(r.time)}</small></span>
      <b>${r.unread ? 'New · ' : ''}${messages ? esc(r.detailState || 'Open chat') : r.pending ? 'Review offer' : esc(r.status)}</b></a>`,
        )
        .join('')
  const title = history ? 'Negotiations' : messages ? 'Messages' : 'My trades'
  const empty = history
    ? 'Choose Find trade on one of your listings to get started.'
    : messages
      ? 'Open a listing and choose Message owner to ask a question.'
      : 'Offers you send or receive will appear here.'
  return `<section class="member-page"><h1>${title}</h1>
    <p>${
      history
        ? 'Your searches on both sites. Only you see these drafts. Sent offers are in <a href="#trades">Trades</a>.'
        : messages
          ? 'Listing questions from both sites. For pickup and offer details, open <a href="#trades">My trades</a>.'
          : 'Offers and trade rooms from both sites. Find unsent drafts in <a href="#negotiations">Negotiations</a>.'
    }</p>
    ${history ? recap(sessions, u, true, true) + insights(sessions, settings()) : ''}<div class="feed">${rows || `<p>${empty}</p><a href="${history ? '#mine' : './'}" class="line">${history ? 'My listings' : 'Browse items'}</a>`}</div></section>`
}
function agentPage() {
  const a = settings(),
    reviews = sessions.filter((t) => reviewable(t) && !t.away),
    digest = recap(sessions, u, true)
  const matches = list().filter(
    (p) =>
      !p.sample &&
      !!p.demo === !!u.demo &&
      !skipSuggestion(a, p) &&
      miles(u.area, p.area) <= u.radius &&
      (u.wishes.includes(p.id) || wishMatch(p, a)?.term || preferenceFor(a, p)?.prefer),
  )
  const memory = lessons(a)
  return `<section class="member-page"><div class="row"><h1>My agent</h1>${btn('preferences', 'Agent settings', 'line')}</div>
    <p>Shared with BarterBot. Only you can send an offer. ${btn('quick', 'Quick setup', 'plain')}</p>
    ${!u.mine.length ? '<div class="setup-invite"><div><strong>Give ' + esc(a.name) + ' something to trade</strong><p>List an item your family has outgrown and say what you’d like in return.</p></div>' + btn('post', 'List an item') + '</div>' : ''}
    ${personal(u, a, mine(), sessions, notifications, !!digest)}
    ${digest}<div class="agent-layout"><div>
    <h2>${esc(a.name)}</h2>
    <p>${esc(a.style)} · ${esc(a.voice || 'Friendly')} · Within ${u.radius} miles of ${esc(u.area)}<br>${esc(u.hours)} · ${a.cash ? 'Up to $' + a.cap + ' at pickup' : 'No cash'}</p>
    <h3>While you’re away</h3><p>${
      !a.away
        ? 'Offline searches are off.'
        : 'Looking for swaps ' +
          [
            a.awayLittle && 'on Little Again',
            a.awayBarter !== false && 'on BarterBot',
            a.awayPartner && 'between both sites',
          ]
            .filter(Boolean)
            .join(', ') +
          '.'
    }</p>
    <h3>Wishlist</h3><p>${esc(a.wishlist.join(', ') || 'Use Open wishlist to add items, sizes and alternatives.')}${a.watch ? '<br>Watching for new listings' : ''}</p>
    ${
      memory.length
        ? '<h3>Learned preferences</h3>' +
          memory
            .map(
              ({ label }, i) =>
                `<div class="row"><span>${esc(label)}</span>${flipButton(memory[i], i)}${btn('forget:' + i, 'Remove', 'plain')}</div>`,
            )
            .join('')
        : ''
    }
    </div><div>
    ${reviews.length || !digest ? '<h2>Ready for review</h2>' + (timeline(reviews) || '<p>No proposals waiting for you.</p>') : ''}
    <a href="#negotiations">All negotiations →</a>
    ${sessions.length ? '<a class="insight-link" href="#negotiations">' + insightLink(sessions, a) + '</a>' : ''}
    <h2>Find a trade</h2>
    ${
      mine()
        .map(
          (p) =>
            `<button class="activity-row" data-do="find:${p.id}">${picture(p)}<span><strong>${esc(p.title)}</strong><small>$${p.value} · Private minimum $${p.floor}</small></span><b>Find trade</b></button>`,
        )
        .join('') || '<p>List an item or relist a hidden one to start a search.</p>'
    }
    ${mine().length ? btn('minimums', 'Edit private minimums', 'plain') : '<a href="#mine">Manage listings →</a>'}
    ${a.wishlist.length || matches.length ? '<h2>Saved and suggested items</h2>' + (matches.map((p) => `<button class="activity-row" data-do="item:${p.id}">${picture(p)}<span><strong>${esc(p.title)}</strong><small>${esc(p.area)} · $${p.value} · ${esc(whyItem(p, u))}</small></span><b>${hits.some((h) => h.listing === p.id) ? 'Watch match' : 'View'}</b></button>`).join('') || '<p>No matches nearby in this catalog yet.</p>') : ''}
    </div></div></section>`
}
function preferences() {
  const a = settings()
  const choice = (key, label, values, current) =>
    `<label>${label}<select name="${key}">${values.map((v) => `<option ${v === current ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>`
  const check = (key, label, value = a[key]) =>
    `<label><input type="checkbox" name="${key}" ${value ? 'checked' : ''}> ${label}</label>`
  show(
    'Agent settings',
    `<form id="preferences">
    <p>Changes apply to both sites. Other members can see your negotiation style, voice and whether you allow cash. Your limits and wishlist stay private.</p>
    <label>Agent name<input name="agentName" required maxlength="28" value="${esc(a.name)}"></label>
    ${choice('voice', 'Conversation style', voices, a.voice || 'Friendly')}
    <small>Friendly sounds warm. Direct keeps it short. Collaborative looks for common ground. Your limits stay the same.</small>
    <div class="row">${choice('style', 'Negotiation style', styles, a.style)}${choice('priority', 'Rank matches by', ['Closest value', 'Highest value', 'Closest'], u.priority)}</div>
    <div class="row">${choice('hours', 'Availability', ['Flexible', ...windows], u.hours)}
    <label>Radius (miles)<input type="number" name="radius" required min="1" max="500" value="${u.radius}"></label></div>
    ${check('preferRated', 'Prefer highly rated traders')}
    <label>Wishlist<textarea name="wishlist" maxlength="622" placeholder="Board books, balance bike">${esc(a.wishlist.join(', '))}</textarea></label>
    <small>Up to 12 items, separated by commas.</small>
    ${check('watch', 'Watch for new listings')}
    ${check('cash', 'Allow cash differences at pickup')}
    <label id="cash-cap">Maximum to pay or receive ($)<input type="number" name="cap" min="1" max="1000" required value="${a.cap || ''}"><small>Agents can negotiate the difference within both owners’ limits. You decide whether to accept the final amount.</small></label>
    <h3>While you’re away</h3>
    ${check('away', 'Negotiate while I’m away')}
    ${awayHelp}
    <div id="partner-choice">
    ${check('awayLittle', 'Within Little Again', a.away ? a.awayLittle : true)}
    ${check('awayBarter', 'Within BarterBot', a.away && a.awayBarter !== false)}
    ${check('awayPartner', 'Between BarterBot and Little Again')}
    <h4>Listing questions</h4>
 ${check('askDetails', 'Let my agent message owners about missing details', a.askDetails)}
 ${check('receiveDetails', 'Receive questions from other agents', a.receiveDetails)}
 <small>When both sides allow it, your agent can ask about an item in Messages and follow up once. Only answers sent to the agent can restart a search. Questions expire after 72 hours. No offer is sent.</small>
 ${scopeHelp}</div>
    <div id="away-choice">${check('awayCash', 'Allow cash differences while away')}<small>Both owners must allow this separately. Your usual maximum applies.</small></div>
    <details><summary>BarterBot only</summary>${check('loops', 'Look for three-way trades', u.loops)}${check('services', 'Consider services and lessons', u.services)}</details>
    <button class="solid">Save settings</button></form>`,
  )
  const form = $('#preferences'),
    fields = form.elements
  function sync() {
    const cash = fields.cash.checked,
      away = fields.away.checked
    $('#cash-cap').hidden = fields.cap.disabled = !cash
    $('#partner-choice').hidden = fields.awayPartner.disabled = !away
    $('#away-choice').hidden = fields.awayCash.disabled = !away || !cash
  }
  form.onchange = sync
  sync()
}
async function savePreferences(d) {
  const wishlist = [
    ...new Set(
      d.wishlist
        .split(/[,\n]/)
        .map((v) => v.trim())
        .filter(Boolean),
    ),
  ]
  if (d.away && !d.awayLittle && !d.awayBarter && !d.awayPartner)
    throw Error('Choose where to look or turn off offline negotiations.')
  if (!d.agentName.trim()) throw Error('Give your agent a name.')
  if (wishlist.length > 12 || wishlist.some((v) => v.length > 50))
    throw Error('Enter up to 12 items of 50 characters or fewer.')
  if (d.watch && !wishlist.length) throw Error('Add a wishlist item or turn off the watch.')
  await save({
    priority: d.priority,
    hours: d.hours,
    radius: +d.radius,
    loops: !!d.loops,
    services: !!d.services,
    agent: {
      ...settings(),
      name: d.agentName.trim(),
      style: d.style,
      voice: d.voice,
      wishlist,
      watch: !!d.watch,
      preferRated: !!d.preferRated,
      cash: !!d.cash,
      cap: d.cash ? +d.cap : 0,
      away: !!d.away,
      awayLittle: !!(d.away && d.awayLittle),
      awayBarter: !!(d.away && d.awayBarter),
      awayPartner: !!(d.away && d.awayPartner),
      askDetails: !!(d.away && d.askDetails),
      receiveDetails: !!(d.away && d.receiveDetails),
      awayCash: !!(d.away && d.cash && d.awayCash),
    },
  })
  notice('Agent settings saved on both sites.')
}

async function question(id) {
  if (!u) return auth(false)
  if (account.identity?.draft) return reviewProfile()
  const p = list().find((item) => item.id === id)
  if (!p || p.sample || !!p.demo !== !!u.demo) throw Error('This listing is unavailable.')
  const inbox = await request({ action: 'inbox' })
  const existing = inbox.find((r) => !r.window && r.ids[0] === id)
  location.assign(roomURL(existing?.key || (await create([p]))))
}
async function record(entry) {
  await request({ action: 'saveHistory', entry })
  sessions = [entry, ...sessions.filter((t) => t.key !== entry.key)].slice(0, 30)
}
function reviewSession(t) {
  const ready = reviewable(t)
  const paused = permissionOff(t, settings())
  const note = awayNote(t, settings())
  const status = rooms.find((r) => r.key === t.room)?.status || t.status
  show(
    paused
      ? resultOf(t, settings())
      : ready
        ? 'Review your swap'
        : status === 'No match'
          ? t.away
            ? resultOf(t, settings())
            : 'No agreement'
          : status,
    `<p>${esc(scopeOf(t))} · ${when(t.time)}${t.away ? ' · While away' : ''}</p>
     ${note ? '<p class="outcome-note">' + esc(note) + '</p>' : ''}
     ${ready ? matchNote(t, u) : ''}
     ${swapItems(t.snapshot)}
     ${t.window ? `<p class="practice-note"><b>${esc(t.window)} · ${esc(cashText(t.adjustment))}</b></p>` : ''}
     <h3>Conversation</h3>
     <div class="exchange">${conversation(t) || '<p>No replies recorded.</p>'}</div>${searchNotes(t)}
     ${
       ready
         ? `<p>Sending an offer holds the items for up to 48 hours while the other owners decide.</p>
     <div class="actions">${btn('send', 'Approve & send')}${btn('revise:' + t.key, 'Change terms', 'line')}${btn('dismiss:' + t.key, 'Decline privately', 'plain')}</div>`
         : t.room
           ? `<a class="solid" href="${roomURL(t.room)}">View trade</a>`
           : paused
             ? '<div class="actions">' +
               btn('preferences', 'Agent settings') +
               btn('dismiss:' + t.key, 'Decline privately', 'plain') +
               '</div>'
             : note
               ? ''
               : '<p>No offer was sent.</p>'
     }`,
  )
  if (ready) proposal = t
}
async function currentDraft(key) {
  const { sessions: latest } = await request({ action: 'history' })
  const t = latest.find((s) => s.key === key)
  const viewed = sessions.find((s) => s.key === key)
  const signature = (s) =>
    JSON.stringify([
      s.ids,
      s.window,
      s.adjustment,
      s.snapshot.map((p) => Object.entries(p).sort(([a], [b]) => a.localeCompare(b))),
    ])
  if (!t || !viewed || !draftReady(t) || signature(t) !== signature(viewed))
    throw Error('This proposal changed. Reload Negotiations to review it again.')
  return t
}
function revise(t) {
  if (!t || !reviewable(t)) return
  const slots = windows.filter((w) =>
    [u.hours, ...t.snapshot.slice(1).map((p) => p.hours)].every((h) => !h || h === 'Flexible' || h === w),
  )
  show(
    'Change terms',
    `<form id="revise" data-key="${t.key}">
    <p>Changes stay private until you send this offer.</p>
    ${slots.length ? `<label>Pickup time<select name="window">${slots.map((w) => `<option ${w === t.window ? 'selected' : ''}>${esc(w)}</option>`).join('')}</select></label>` : '<p>No shared pickup times.</p>'}
    ${t.adjustment ? `<label><input type="checkbox" name="keepCash" checked> ${esc(cashText(t.adjustment))}</label><small>Uncheck to propose a straight swap. Everyone’s minimum still applies.</small>` : ''}
    <div class="actions">${slots.length ? '<button class="solid">Save for review</button>' : ''}${btn('draft:' + t.key, 'Back to draft', 'plain')}</div></form>`,
  )
}
async function reviseTerms(key, d) {
  const t = await currentDraft(key)
  const delta = d.keepCash ? t.adjustment : 0
  await checkTrade(t.snapshot, d.window, delta, t.away ? t.key : '')
  const entry = {
    ...t,
    window: d.window,
    adjustment: delta,
    log: [
      ...t.log,
      {
        owner: 0,
        label: 'Revised draft',
        text: 'I changed the terms for review.',
        decision: 'human',
        terms: d.window + ' · ' + cashText(delta),
      },
    ],
  }
  await record(entry)
  draw()
  reviewSession(entry)
}
async function sendProposal() {
  if (!u || !proposal) return
  const t = await currentDraft(proposal.key)
  const room = await create(t.snapshot, [], t.window, t.adjustment || 0, t.away ? t.key : '')
  proposal = null
  // The offline draft is updated atomically by the server when the room is created.
  if (!t.away) {
    try {
      await record({ ...t, status: 'Awaiting approval', room })
    } catch {
      return show(
        'Offer sent',
        `<p>We couldn’t update the history. Follow this offer in My trades.</p><a class="solid" href="${roomURL(room)}">View trade</a>`,
      )
    }
  }
  location.assign(roomURL(room))
}
async function dismiss(key) {
  const t = await currentDraft(key)
  await record({ ...t, status: 'Declined' })
  dialog.close()
  if (!little) return inbox()
  draw()
  teach(
    dialog,
    t.snapshot.at(-1),
    t.adjustment,
    async (update) => {
      await save({ agent: update(settings()) })
      notice('Preference saved.')
    },
    true,
  )
  dialog.querySelector('h2').id = 'dialog-title'
}

async function inbox() {
  const rooms = await request({ action: 'inbox' })
  sessions = (await request({ action: 'history' })).sessions
  const drafts = sessions.filter(
    (s) => s.away && s.partner && !s.room && ['Review', 'No match'].includes(s.status),
  )
  show(
    'My trades',
    `<p>Shared across BarterBot and Little Again.</p>${drafts.length ? '<h3>While you were away</h3>' + drafts.map((t) => btn('draft:' + t.key, esc(t.snapshot.map((p) => p.title).join(' ⇄ ')) + ' · ' + esc(t.status), 'room')).join('') + '<h3>Rooms</h3>' : ''}${rooms.map((r) => `<a class="room" href="${roomURL(r.key)}">${esc(r.items.map((p) => p.title).join(' ⇄ '))}<br><b>${esc(r.status)}${r.unread ? ' · New' : ''}</b></a>`).join('') || '<p>No conversations yet.</p>'}`,
  )
}
async function save(changes) {
  await request({ action: 'save', revision: account.revision, profile: { ...u, ...changes } })
  await refresh()
}
async function wishesPanel(key, arg, data) {
  if (account.identity?.draft) return reviewProfile()
  return manageWish(
    key,
    arg,
    {
      u,
      agent: settings(),
      own: u.mine.filter((p) => !holds.has(p.id)),
      little: true,
      alerts: notifications,
      save: (agent) => save({ agent }),
      show,
      read: (e) => {
        notifications = notifications.filter((n) => n !== e)
        draw()
      },
    },
    data,
  )
}
async function click(id) {
  const [key, arg, target] = id.split(':')
  if (u && ['block', 'blocks', 'unblock'].includes(key))
    return safetyAction(key, arg, show, 'line', (id) => list().find((p) => p.id === id))
  if (u && key === 'report-item')
    return show('Report listing', listingReport(list().find((p) => p.id === arg)))
  if (little && u) {
    if (['wish-board', 'wish-edit', 'wish-toggle', 'wish-remove'].includes(key)) return wishesPanel(key, arg)
    if (key === 'flip') return save({ agent: flip(settings(), arg) })
    if (key === 'quick') return show('Set up your agent', quickForm(u, true))
    if (key === 'skip-setup') {
      hideSetup(account.handle)
      document.querySelector('.setup-invite')?.remove()
      return
    }
    if (key === 'brief-open') return click('agent')
    if (key === 'brief-counter') return revise(await currentDraft(arg))
    if (key === 'brief-pass' && confirm('Decline this private draft? No one else will be notified.'))
      return dismiss(arg)
  }
  if (little && pages.includes(key)) {
    if (!u) return auth(false)
    dialog.close()
    await activity()
    if (pageKey() === key) return draw()
    location.hash = key
    return
  }
  switch (key) {
    case 'notices':
      return alerts(true)
    case 'alert-draft':
      await activity()
      return click('draft:' + arg)
    case 'my-ratings':
      return show(
        'My ratings and reviews',
        reputationPanel(u.name, await request({ action: 'reputation', owner: 'me' })),
      )
    case 'edit-profile':
      return editProfile()
    case 'security':
      return security()
    case 'delete-account':
      return security(true)
    case 'recover':
      return recover()
    case 'preferences':
      return preferences()
    case 'minimums':
      return show(
        'Private minimums',
        `<form id="minimums"><p>Set the lowest trade value you’ll accept for each active Little Again listing. Only you can see these amounts.</p>
        ${mine()
          .map(
            (p) =>
              `<label>${esc(p.title)} · Listed at $${p.value}<input type="number" required min="0" max="${p.value}" name="${p.id}" value="${p.floor}"></label>`,
          )
          .join('')}
        <button class="solid">Save minimums</button></form>`,
      )
    case 'forget':
      return save({ agent: forget(settings(), arg) })
    case 'question':
      return question(arg)
    case 'close':
      return dialog.close()
    case 'browse':
      return $('#shop').scrollIntoView({ behavior: 'smooth' })
    case 'filter':
      category = arg
      return grid()
    case 'item':
      return item(list().find((p) => p.id === arg))
    case 'example':
      return exampleConsent(arg)
    case 'practice':
      return practice(arg)
    case 'retry':
      if (arg === 'cotton' && dialog.open && $('#result [data-do="retry:cotton"]')) return practice(arg, true)
      return
    case 'about':
      location.hash = 'how'
      return
    case 'back':
      history.replaceState(null, '', location.pathname + location.search)
      draw()
      window.scrollTo(0, 0)
      return
    case 'login':
    case 'register':
      return auth(key === 'register')
    case 'social':
      if (oauth && ['google', 'facebook'].includes(arg)) {
        if (pageKey()) sessionStorage.setItem('little-return-page', pageKey())
        else sessionStorage.removeItem('little-return-page')
        return oauth.social(arg)
      }
      return
    case 'logout':
      await request({ action: 'logout' })
      clearSession()
      if (pageKey()) history.replaceState(null, '', location.pathname)
      return refresh()
    case 'inbox':
      return inbox()
    case 'inspect':
      return inspect(owned(arg))
    case 'trade':
      if ([...holds.values()].some((r) => r.key === arg)) location.assign(roomURL(arg))
      return
    case 'edit':
      return post(owned(arg, true))
    case 'find':
      return findTrade(owned(arg, true))
    case 'match':
      return item(
        list().find((p) => p.id === target),
        owned(arg, true).id,
      )
    case 'local-find':
      disconnect()
      remote = null
      draw()
      return findTrade(owned(arg, true))
    case 'post':
      return post()
    case 'account':
      return profile()
    case 'toggle':
      owned(arg, true)
      await save({ mine: u.mine.map((p) => (p.id === arg ? { ...p, hidden: !p.hidden } : p)) })
      if (!onMine()) profile()
      return
    case 'consent':
      return consent(arg)
    case 'connect': {
      $('#error').textContent = ''
      const { engine, network } = await connect()
      remote = await discover(engine, network, peer)
      category = 'All'
      dialog.close()
      draw()
      if (arg) return findTrade(owned(arg, true))
      if (little && pageKey()) {
        history.replaceState(null, '', location.pathname)
        draw()
      }
      window.scrollTo(0, 0)
      return
    }
    case 'disconnect':
      disconnect()
      remote = null
      category = 'All'
      draw()
      return
    case 'draft': {
      const t = sessions.find((s) => s.key === arg)
      if (!t) throw Error('Reload to see your latest negotiations.')
      reviewSession(t)
      if (t.away) {
        await request({ action: 'seen', key: t.key })
        notifications = notifications.filter((n) => n.key !== t.key)
        paintBell()
      }
      return
    }
    case 'revise':
      return revise(sessions.find((s) => s.key === arg))
    case 'dismiss':
      return dismiss(arg)
    case 'send':
      return sendProposal()
  }
}
async function submit(form) {
  const data = Object.fromEntries(new FormData(form))
  switch (form.id) {
    case 'safety-report': {
      const p = list().find((p) => p.id === form.dataset.item)
      await request({
        action: 'reportListing',
        owner: p.owner,
        listing: p.id,
        reason: data.reason,
        details: data.details,
      })
      dialog.close()
      return notice('Report sent privately to the marketplace operator.')
    }
    case 'wish-entry':
      return wishesPanel('wish-save', form.dataset.index, data)
    case 'quick-setup':
      await save(quickPatch(u, data, true))
      hideSetup(account.handle)
      if (pageKey() === 'agent') draw()
      else location.hash = 'agent'
      return notice('Preferences saved on both sites.')
    case 'edit-profile':
      return updateMember(form, data)
    case 'recover':
      await request({ ...data, action: 'recover' })
      auth(false)
      return notice('Password updated. Sign in and generate a new recovery code.')
    case 'recoveryCode': {
      const { code } = await request({
        action: 'recoveryCode',
        current: data.current,
        handle: account.handle,
      })
      return show(
        'Save your recovery code',
        `<p>Store this code in your password manager. It’s shown only once and can reset your password on either site.</p><code class="secret">${esc(code)}</code>${btn('close', 'I’ve saved my code')}`,
      )
    }
    case 'deleteAccount':
      await request({ ...data, action: 'deleteAccount' })
      clearSession()
      location.replace('./')
      return
    case 'minimums':
      await save({
        mine: u.mine.map((p) =>
          p.site === 'littleagain' && Object.hasOwn(data, p.id) ? { ...p, floor: +data[p.id] } : p,
        ),
      })
      return notice('Minimums updated.')
    case 'preferences':
      return savePreferences(data)
    case 'revise':
      return reviseTerms(form.dataset.key, data)
    case 'negotiate':
      return run(data)
    case 'review':
    case 'register':
    case 'login': {
      if (data.area) {
        const area = Object.keys(places).find((a) => a.toLowerCase() === data.area.trim().toLowerCase())
        if (!area) throw Error('Try a US ZIP or city with the state, like Boston, MA.')
        data.area = area
      }
      if (form.id === 'review') {
        if (!account?.identity?.draft) return
        if (!data.name.trim() || data.name.includes('@'))
          throw Error('Enter a display name without an email address.')
        if (data.area !== u.area) {
          const result = await request({
            action: 'save',
            revision: account.revision,
            profile: { ...u, area: data.area },
          })
          account.revision = result.revision
          u.area = data.area
        }
        await request({
          action: 'profile',
          revision: account.revision,
          name: data.name.trim(),
          handle: data.handle,
          avatar: u.avatar || '',
        })
        await refresh()
        return notice('Your profile is ready.')
      }
      const { token, refresh: rt } = await request({ action: form.id, ...data })
      login({ token, refresh: rt })
      if (location.hash === '#login') history.replaceState(null, '', location.pathname + location.search)
      return refresh()
    }
    case 'post': {
      const { image, ...fields } = data
      if (+fields.floor > +fields.value) throw Error('Your minimum cannot exceed your trade value.')
      const original = form.dataset.id ? owned(form.dataset.id, true) : null
      if (!form.photos.length) throw Error('Add at least one photo.')
      if (!checkListing(fields, u.mine, original?.id)) return
      const photos = []
      for (const src of form.photos) photos.push(await uploadImage(src))
      const p = {
        ...original,
        ...fields,
        owner: 0,
        value: +fields.value,
        floor: +fields.floor,
        site: local.name,
        id: original?.id || crypto.randomUUID(),
        cat: 'Baby & kids',
        method: original?.method || 'Meet nearby',
        photos,
        mode: 'Trade only',
      }
      await save({ mine: original ? u.mine.map((x) => (x.id === p.id ? p : x)) : [p, ...u.mine] })
      if (!onMine()) {
        history.pushState(null, '', '#mine')
        draw()
        window.scrollTo(0, 0)
      }
      notice(original ? 'Listing updated.' : 'Listing published.')
      return
    }
  }
}
async function handle(fn) {
  if (busy) return
  busy = true
  document.body.classList.add('busy')
  try {
    await fn()
  } catch (e) {
    if ($('#engine') && dialog.open && !$('#result').textContent)
      $('#engine').textContent = 'Stopped · No offer sent'
    notice(e.message)
    if (dialog.open) dialog.scrollTop = dialog.scrollHeight
  } finally {
    busy = false
    document.body.classList.remove('busy')
  }
}
document.addEventListener('click', (e) => {
  const filter = e.target.closest('[data-outcome]')
  if (filter) return filterHistory(filter)
  const id = e.target.closest('[data-do]')?.dataset.do
  if (id) handle(() => click(id))
})
document.addEventListener('submit', (e) => {
  if (e.target.id === 'teach-agent') return
  e.preventDefault()
  handle(() => submit(e.target))
})
dialog.addEventListener('cancel', (e) => {
  if (busy) e.preventDefault()
})
function routeGuide() {
  if (busy) return
  dialog.close()
  draw()
  window.scrollTo(0, 0)
  if (inGuide()) exampleConsent(location.hash.slice(5))
  else if (little && pageKey() && !u) auth(false)
}
window.addEventListener('hashchange', routeGuide)
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload()
})
handle(async () => {
  if (little && sessionStorage.getItem('little-return-page')) {
    const key = sessionStorage.getItem('little-return-page')
    sessionStorage.removeItem('little-return-page')
    if (token() && pages.includes(key) && !location.hash) history.replaceState(null, '', '#' + key)
  }
  try {
    await refresh()
  } catch (e) {
    if (!token()) await refresh()
    else throw e
  }
  if (inGuide()) return exampleConsent(location.hash.slice(5))
  if (oauth?.socialError) {
    auth(false)
    $('#error').textContent = oauth.socialError
    return
  }
  if (little && account?.identity?.draft) return reviewProfile()
  if (little && location.hash.startsWith('#listing-')) {
    const listing = market.find((p) => p.id === location.hash.slice(9))
    history.replaceState(null, '', location.pathname)
    return listing ? item(listing) : notice('This listing is no longer available.')
  }
  if (little && pageKey()) return u ? undefined : auth(false)
  if (['#trades', '#inbox', '#login'].includes(location.hash)) u ? await inbox() : auth(false)
})
