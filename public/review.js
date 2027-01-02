import { windows, voices, styles, defaultsForAgent, preferenceFor, wishMatch, affinity } from './matching.js'
// Both sites show the owner's view of the same private history. Never infer
// a final cash amount from an earlier proposal or treat a draft as a trade.
export function scopeOf(t) {
  const sites = new Set(t.snapshot.map((p) => (p.site === 'littleagain' ? 'Little Again' : 'BarterBot')))
  return sites.size > 1 ? 'BarterBot × Little Again' : [...sites][0]
}
export function permissionOff(t, agent) {
  if (!t.away || t.room || t.status !== 'Review') return false
  const scope = scopeOf(t)
  return (
    !agent?.away ||
    (scope === 'Little Again'
      ? !agent.awayLittle
      : scope === 'BarterBot'
        ? agent.awayBarter === false
        : !agent.awayPartner)
  )
}
export function resultOf(t, agent) {
  if (t.room || !t.away) return t.status
  if (t.status === 'No match') {
    const decline = t.log.findLast((e) => e.decision === 'decline')
    if (!decline) return 'No match'
    return decline.owner ? 'Their agent passed' : 'Your agent passed'
  }
  if (permissionOff(t, agent))
    return t.log.some((e) => e.decision === 'counter') ? 'Counteroffer paused' : 'Draft paused'
  if (t.status !== 'Review') return t.status
  return t.log.some((e) => e.decision === 'counter') ? 'Counteroffer to review' : 'Review proposal'
}
export function termsOf(t) {
  if (!t.agreed || t.room || t.status !== 'Review') return ''
  const d = t.adjustment
  return [t.window, d ? (d > 0 ? 'You add $' : 'You receive $') + Math.abs(d) + ' at pickup' : 'No cash']
    .filter(Boolean)
    .join(' · ')
}
export function alertFor(event, history, agent) {
  const t = event.away && history.find((row) => row.key === event.key)
  if (!t) return event
  return {
    ...event,
    kind: resultOf(t, agent) + ' · ' + scopeOf(t),
    title: t.snapshot.map((p) => p.title).join(' ⇄ '),
  }
}
export function awayNote(t, agent) {
  if (!t.away || t.room) return ''
  if (permissionOff(t, agent))
    return 'Offline searches for this swap are off. Both owners must opt in before you can send this offer.'
  if (t.status === 'No match') {
    const decline = t.log.findLast((e) => e.decision === 'decline')
    if (!decline) return 'No offer was sent.'
    const proposal = t.log.find((e) => e.decision === 'offer')
    return !proposal && t.snapshot[0].want && t.snapshot[0].want !== 'Open to offers'
      ? 'You asked for “' + t.snapshot[0].want + '”. No offer was sent.'
      : 'No offer was sent. Both listings stayed available.'
  }
  if (t.status !== 'Review') return ''
  if (t.log.at(-1)?.decision === 'human')
    return 'You revised this draft. Check the updated terms before sending.'
  const counter = t.log.find((e) => e.decision === 'counter')
  if (t.log.filter((e) => e.decision === 'counter').length === 2)
    return 'The agents settled on a revised price for you to review. Only you can send the offer.'
  if (counter && counter.terms?.includes(' → '))
    return 'The other agent suggested a different pickup time. Your agent recommends the revised swap.'
  if (counter) return 'Your agent recommends the revised terms. You decide whether to send the offer.'
  return 'Your agent found a possible swap. Only you can see this draft.'
}
export const awayHelp = `<small>Every 15 minutes, your agent looks for swaps with other members who opted in. Only you see the drafts your agent starts. You decide what to send.</small>`
export const scopeHelp = `<details><summary>How offline searches work</summary>
<p>Hosted AI compares your listings, trade requests, style and pickup times. You can take part in up to five negotiations per day (UTC), including replies. Searches pause when the shared budget runs low.</p>
<p>For swaps between sites, both owners must opt in. Until you turn this off, the service can read the public networks and children’s listings at barterbot-market.vercel.app and little-again-swap.vercel.app. Each site checks its listing ID, the other item’s value, pickup time and proposed cash difference. Your password and private limits stay private. Connecting in your browser is a separate choice.</p></details>`

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
export function whyItem(item, u, give) {
  const a = u.agent || {},
    rule = preferenceFor(a, item),
    hit = wishMatch(item, a)
  if (rule?.prefer) return 'You asked for more like “' + rule.title + '”.'
  if (u.wishes?.includes(item.id)) return 'You saved this listing.'
  if (hit)
    return (
      (hit.term === hit.match
        ? 'It matches “' + hit.term + '” on your wishlist.'
        : 'You’d also accept “' + hit.match + '” instead of “' + hit.term + '”.') +
      (hit.preferred ? ' It’s your preferred brand.' : '')
    )
  if (give && affinity(give.want, item)) return 'You asked for “' + give.want + '” in return.'
  if (give?.value === item.value) return 'Both listings are valued at $' + item.value + '.'
  return ''
}
export function matchNote(t, u) {
  const why = whyItem(t.snapshot.at(-1), u, t.snapshot[0])
  const [own, other] = [t.snapshot[0], t.snapshot.at(-1)]
  const reasons = [why]
  if (
    t.snapshot.length === 2 &&
    other?.want &&
    other.want !== 'Open to offers' &&
    affinity(other.want, own) >= 0.5
  )
    reasons.push('The other owner asked for “' + other.want + '”.')
  if (
    t.agreed &&
    !t.room &&
    t.status === 'Review' &&
    t.adjustment &&
    other.value - own.value === t.adjustment
  )
    reasons.push('The $' + Math.abs(t.adjustment) + ' difference balances the two listed values.')
  return reasons.some(Boolean)
    ? '<p class="match-why"><strong>Why this match?</strong> ' +
        escape(reasons.filter(Boolean).join(' ')) +
        '</p>'
    : ''
}
// History is bounded. Only report recorded outcomes, never estimated search volume.
export function recapData(sessions, agent, now = Date.now()) {
  const ready = [],
    paused = [],
    passed = []
  for (const t of sessions) {
    if (!t.away || t.demo || t.room || t.snapshot?.length !== 2) continue
    if (t.status === 'Review' && t.agreed) (permissionOff(t, agent) ? paused : ready).push(t)
    if (t.status === 'No match' && t.time <= now && now - t.time < 7 * 86400000) passed.push(t)
  }
  return { ready, paused, passed }
}
export function briefImage(p) {
  const file = p.photos?.[0]
  const photo = Number.isInteger(file)
    ? 'photos/' + file + '.jpg'
    : /^https:\/\/project-ref\.invalid\//.test(file)
      ? file
      : ''
  return photo ? '<img loading="lazy" alt="" src="' + escape(photo) + '">' : ''
}
function briefItem(p, label) {
  return `<div>${briefImage(p)}<span><small>${label}</small><strong>${escape(p.title)}</strong></span></div>`
}
function changedTerms(t, agent) {
  if (t.log.at(-1)?.decision === 'human') return awayNote(t, agent)
  const counter = t.log.find((e) => e.decision === 'counter')
  if (!counter) return ''
  const initial = t.log.find((e) => e.decision === 'offer')?.terms
  if (!initial) return awayNote(t, agent)
  return 'Original offer · ' + initial
}
export function recap(sessions, u, little = false, compact = false) {
  if (!u) return ''
  const agent = { ...defaultsForAgent(), ...u.agent }
  const { ready, paused, passed } = recapData(sessions, agent)
  if (!(ready.length + paused.length + passed.length)) return ''
  const title = [
    ready.length && ready.length + ' to review',
    paused.length && paused.length + ' paused',
    passed.length && passed.length + ' passed over in the last 7 days',
  ]
    .filter(Boolean)
    .join(' · ')
  if (compact)
    return `<button type="button" class="brief-link" data-do="brief-open"><strong>While you were away</strong><span>${title}</span><b>View recap →</b></button>`
  const first = u.name?.trim().split(/\s+/)[0]
  const greeting = 'Welcome back' + (first && !/[_@]/.test(first) ? ', ' + escape(first) : '') + '.'
  const action = (key, label) => `<button type="button" data-do="${escape(key)}">${label}</button>`
  const review = little ? 'draft:' : 'session:'
  const day = (t) => new Date(t.time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const origin = (t) => escape(scopeOf(t)) + ' · ' + day(t)
  const group = (items, label) =>
    items.length
      ? `<details><summary>${label} (${items.length})</summary>${items.map((t) => `<div class="brief-outcome"><small>${origin(t)}</small><strong>${escape(resultOf(t, agent))} · ${escape(t.snapshot[1].title)}</strong><p>${escape(t.log.findLast((e) => e.decision === 'decline')?.text || awayNote(t, agent))}</p>${action(review + t.key, 'View details')}</div>`).join('')}</details>`
      : ''
  return `<div class="return-brief">
 <div class="brief-intro"><strong>While you were away</strong><h2>${greeting}</h2><div>${escape(agent.name)}’s activity · ${title}</div></div>
 ${ready
   .map(
     (t) => `<div class="brief-proposal">
 <div class="brief-caption"><b>${escape(resultOf(t, agent))}</b><small>${origin(t)}</small></div>
 <div class="brief-pair">${briefItem(t.snapshot[0], 'You give')}<b aria-hidden="true">⇄</b>${briefItem(t.snapshot[1], 'You get')}</div>
 <strong>${escape(termsOf(t))}</strong>
 ${matchNote(t, u)}
 ${changedTerms(t, agent) ? '<p>' + escape(changedTerms(t, agent)) + '</p>' : ''}
 <div class="brief-actions">${action(review + t.key, 'Review offer')}${action('brief-counter:' + t.key, 'Counter')}${action('brief-pass:' + t.key, 'Decline')}</div>
 </div>`,
   )
   .join('')}
 ${ready.length ? '<small>Private drafts. Nothing is sent until you approve.</small>' : ''}
 ${sessions.length >= 30 ? '<small>Based on your 30 most recent negotiations.</small>' : ''}
 ${group(paused, 'Paused drafts')}${group(passed, 'Swaps that didn’t work out')}
 </div>`
}

// Keep the saved conversation in the viewer's perspective on either site.
const background = new Set(['Discovery', 'Shortlist', 'Route check', 'Terms checked', 'Selection'])
const passed = (e) => e.decision === 'decline' || e.label === 'Passed'
const searchStep = (e) => background.has(e.label) && !e.decision
export function conversation(t) {
  return t.log
    .filter((e) => !searchStep(e))
    .map((e) => {
      if ((!e.decision && !e.round && !passed(e)) || e.wording === 'summary')
        return '<p class="trade-note">' + escape(e.text) + '</p>'
      const human = e.decision === 'human'
      const peer = e.owner && t.snapshot.find((p) => p.owner === e.owner)
      const name = peer?.name?.replace(/ · Demo$/, '')
      const who = human
        ? 'You'
        : e.owner
          ? name
            ? name + '’s agent'
            : 'Other agent'
          : t.agentName
            ? t.agentName + ' · Your agent'
            : 'Your agent'
      return (
        '<div class="turn exchange-line ' +
        (e.owner ? 'theirs' : 'ours') +
        '"><div><div class="speaker">' +
        escape(who) +
        ' <small>' +
        escape(e.label || 'Update') +
        '</small></div><p>' +
        escape(e.text) +
        '</p>' +
        (e.terms ? '<span class="counter-terms">' + escape(e.terms) + '</span>' : '') +
        '</div></div>'
      )
    })
    .join('')
}
export function searchNotes(t) {
  const events = t.log.filter(searchStep)
  return events.length
    ? '<details class="search-notes"><summary>How the search ran</summary>' +
        events.map((e) => '<p>' + escape(e.text) + '</p>').join('') +
        '</details>'
    : ''
}
export function insightLink(history, agent) {
  const n = insightData(history, agent).listings
  return 'Agent insights · ' + n + (n === 1 ? ' distinct listing' : ' distinct listings') + ' →'
}
function outcomeTags(t, agent) {
  const tags = ['all']
  if (t.status === 'Review' && t.agreed && !t.room && !permissionOff(t, agent)) tags.push('review')
  if (t.log.some((e) => e.decision === 'counter')) tags.push('counter')
  if (t.status === 'No match' && t.log.some(passed)) tags.push('passed')
  return tags
}
export function insightData(history, agent) {
  const listings = new Set()
  const counts = { all: 0, review: 0, counter: 0, passed: 0 }
  let searches = 0,
    checked = 0,
    shortlisted = 0
  for (const t of history) {
    if (t.demo) continue
    for (const tag of outcomeTags(t, agent)) counts[tag]++
    for (const p of t.snapshot.slice(1)) if (p.id) listings.add(p.id)
    // A browser scan can revisit the same listing. Away jobs only have a pair.
    const scan = t.log.find((e) => e.label === 'Shortlist')
    const legacy = scan?.text?.match(/^(\d+) trade listings? checked\. (\d+) shortlisted /)
    const total = scan?.checked ?? Number(legacy?.[1]),
      selected = scan?.shortlisted ?? Number(legacy?.[2])
    if (
      !t.away &&
      Number.isSafeInteger(total) &&
      total >= 0 &&
      Number.isSafeInteger(selected) &&
      selected >= 0 &&
      selected <= total
    ) {
      searches++
      checked += total
      shortlisted += selected
    }
  }
  return { ...counts, listings: listings.size, searches, checked, shortlisted }
}
export function insights(history, agent) {
  const d = insightData(history, agent)
  if (!d.all) return ''
  const tally = (n, word) => n + ' ' + word + (n === 1 ? '' : word.endsWith('ch') ? 'es' : 's')
  return `<section class="insight" aria-label="Agent insights">
 <h2>Agent insights</h2>
 <p><strong>${tally(d.listings, 'distinct listing')}</strong> in ${tally(d.all, 'saved search')} across both sites. ${history.length >= 30 ? 'Showing the latest 30.' : ''}</p>
 ${d.searches ? '<p>' + tally(d.searches, 'browser search') + ' · ' + tally(d.checked, 'listing check') + ' · ' + d.shortlisted + ' shortlisted.' + (d.searches > 1 ? ' Repeat checks count separately.' : '') + '</p>' : ''}
 <div class="outcomes" role="group" aria-label="Filter negotiation history">${Object.entries({
   all: 'All',
   review: 'To review',
   counter: 'Countered',
   passed: 'Agents passed',
 })
   .map(
     ([key, title]) =>
       `<button type="button" data-outcome="${key}" aria-pressed="${key === 'all'}" ${!d[key] ? 'disabled' : ''}>${title} <b>${d[key]}</b></button>`,
   )
   .join('')}</div></section>`
}
export function restoreFilter(key) {
  const active = [...document.querySelectorAll('[data-outcome]:enabled')].find(
    (b) => b.dataset.outcome === key,
  )
  if (active) filterHistory(active)
}
export function filterHistory(button) {
  const root = button.closest('.insight').parentElement
  for (const b of root.querySelectorAll('[data-outcome]'))
    b.setAttribute('aria-pressed', String(b === button))
  for (const row of root.querySelectorAll('[data-record]'))
    row.hidden = !row.dataset.record.split(' ').includes(button.dataset.outcome)
}
export function swapItems(items) {
  return (
    '<div class="swap-items">' +
    items
      .map((p, i) => {
        const role = i === 0 ? 'Your listing' : i === items.length - 1 ? 'In return' : 'Also in this swap'
        const site = p.site === 'littleagain' ? 'Little Again' : 'BarterBot'
        return `<div>${briefImage(p)}<span><small>${role} · ${site}</small><strong>${escape(p.title)}</strong></span><b>$${escape(p.value)}</b></div>`
      })
      .join('') +
    '</div>'
  )
}
export function historyRow(t, agent, little = false, status = t.status) {
  const item = t.snapshot.at(-1)
  const tags = outcomeTags(t, agent)
  const decline = tags.includes('passed') && t.log.findLast(passed)
  const reason =
    decline?.text || (t.status === 'No match' && t.log.findLast((e) => e.label === 'Search ended')?.text)
  const label =
    t.away && !t.room
      ? resultOf(t, agent)
      : tags.includes('review')
        ? 'Review proposal'
        : decline
          ? decline.owner
            ? 'Their agent passed'
            : 'Your agent passed'
          : status
  const time = new Date(t.time).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const sub = termsOf(t) || reason || ''
  return `<button type="button" data-record="${tags.join(' ')}" class="history-row ${little ? 'activity-row' : 'mini'}" data-do="${little ? 'draft' : 'session'}:${escape(t.key)}">
 ${briefImage(item) || '<i aria-hidden="true">⇄</i>'}
 <span><small>${escape(scopeOf(t))}${t.away ? ' · While away' : ''} · ${escape(time)}</small>
 <strong>${t.snapshot.map((p) => escape(p.title)).join(' ⇄ ')}</strong>
 ${sub ? '<small class="excerpt">' + escape(sub) + '</small>' : ''}</span>
 <b>${escape(label)}</b></button>`
}

// This invitation can be dismissed locally. Preferences themselves live in the shared account.
const introKey = (id) => 'marketplace:setup:' + id
const hiddenInvites = new Set()
export function hideSetup(id) {
  hiddenInvites.add(id)
  try {
    localStorage.setItem(introKey(id), '1')
  } catch {}
}
export function welcome(u, id, sessions) {
  if (
    !u ||
    !id ||
    u.demo ||
    u.mine.length ||
    sessions.length ||
    u.agent?.wishlist?.length ||
    u.agent?.away ||
    hiddenInvites.has(id)
  )
    return ''
  try {
    if (localStorage.getItem(introKey(id))) return ''
  } catch {}
  return `<aside class="setup-invite"><div><strong>What would you trade for?</strong>
 <p>Tell your agent what to look for. It can suggest a swap and negotiate the details. You decide what to send.</p></div>
 <button type="button" data-do="quick" class="setup-start">Set up my agent</button>
 <button type="button" data-do="skip-setup" class="setup-skip">Maybe later</button></aside>`
}
export function quickForm(u, little = false) {
  const a = { ...defaultsForAgent(), ...u.agent }
  const select = (name, title, list, value) =>
    `<label>${title}<select name="${name}">${list.map(([v, label = v]) => `<option value="${v}" ${value === v ? 'selected' : ''}>${label}</option>`).join('')}</select></label>`
  return `<form id="quick-setup" class="setup-form"><p>Once you list something, ${escape(a.name)} can compare offers, suggest a counter or walk away. You review the terms before sending an offer.</p>
 <label>What’s on your wishlist?<textarea name="wishlist" maxlength="622" rows="2" placeholder="${little ? 'Board books, wooden train set' : 'Record player, guitar lessons'}">${escape(a.wishlist.join(', '))}</textarea></label>
 <small>Separate items with commas. Your wishlist stays private.</small>
 <div class="setup-pair"><label>Radius (miles)<input type="number" name="radius" min="1" max="500" required value="${escape(u.radius)}"></label>
 ${select(
   'hours',
   'Pickup time',
   ['Flexible', ...windows].map((h) => [h]),
   u.hours,
 )}</div>
 ${select(
   'style',
   'Negotiation style',
   [
     ['Balanced', 'Balanced · Weigh fit and value'],
     ['Firm', 'Firm · Protect my asking value'],
     ['Flexible', 'Flexible · Consider alternatives'],
   ],
   a.style,
 )}
 ${select(
   'voice',
   'Conversation style',
   voices.map((v) => [v]),
   a.voice || 'Friendly',
 )}
 ${
   a.away
     ? '<p>Offline searches are on. Manage permissions in Agent settings.</p>'
     : `<label class="setup-away"><input name="away" type="checkbox">Look for swaps on ${little ? 'Little Again' : 'BarterBot'} while I’m away</label>
 <small>Optional. Hosted AI checks for local swaps with other opted-in owners every 15 minutes. You review private drafts. This won’t enable cash, messages or searches between sites.</small>`
 }
 <p>These preferences apply on both sites. You can change them in My agent.</p>
 <div role="alert"></div><button class="setup-start">Save preferences</button>
 <button type="button" class="setup-skip" data-do="close">Cancel</button></form>`
}
export function quickPatch(u, d, little = false) {
  const a = { ...defaultsForAgent(), ...u.agent }
  const wishlist = [
    ...new Set(
      d.wishlist
        .split(/[,\n]/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  ]
  if (wishlist.length > 12 || wishlist.some((x) => x.length > 50))
    throw Error('Enter up to 12 items, each 50 characters or fewer.')
  if (a.watch && !wishlist.length)
    throw Error('Keep at least one item or turn off your wishlist watch first.')
  if (
    !Number.isInteger(+d.radius) ||
    +d.radius < 1 ||
    +d.radius > 500 ||
    !['Flexible', ...windows].includes(d.hours) ||
    !styles.includes(d.style) ||
    !voices.includes(d.voice)
  )
    throw Error('Check your search and negotiation preferences.')
  Object.assign(a, { wishlist, voice: d.voice, style: d.style })
  if (a.wishDetails) a.wishDetails = a.wishDetails.filter((r) => wishlist.includes(r.term))
  if (!a.away && d.away)
    Object.assign(a, {
      away: true,
      awayBarter: !little,
      awayLittle: little,
      awayPartner: false,
      awayCash: false,
      askDetails: false,
      receiveDetails: false,
    })
  return { agent: a, hours: d.hours, radius: +d.radius }
}
