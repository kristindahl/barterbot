import { defaultsForAgent, preferenceFor, watchTerm, affinity } from './matching.js'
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
    term = watchTerm(item, a.wishlist)
  if (rule?.prefer) return 'You asked for more like “' + rule.title + '”.'
  if (u.wishes?.includes(item.id)) return 'You saved this listing.'
  if (term) return 'It matches “' + term + '” on your wishlist.'
  if (give && affinity(give.want, item)) return 'You asked for “' + give.want + '” in return.'
  if (give?.value === item.value) return 'Both listings are valued at $' + item.value + '.'
  return ''
}
export function matchNote(t, u) {
  const why = whyItem(t.snapshot.at(-1), u, t.snapshot[0])
  return why ? '<p class="match-why"><strong>Why this match?</strong> ' + escape(why) + '</p>' : ''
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
function briefItem(p, label) {
  const file = p.photos?.[0]
  const photo = Number.isInteger(file)
    ? 'photos/' + file + '.jpg'
    : /^https:\/\/project-ref\.invalid\//.test(file)
      ? file
      : ''
  return `<div>${photo ? '<img loading="lazy" alt="" src="' + escape(photo) + '">' : ''}<span><small>${label}</small><strong>${escape(p.title)}</strong></span></div>`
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
