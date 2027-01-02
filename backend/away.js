import {
  suggestedAdjustment,
  compromise,
  skipSuggestion,
  feedbackPenalty,
  preferenceFor,
  miles,
  service,
  windows,
  affinity,
  ratingBoost,
  wishPriority,
  brief,
  explainTurn,
  turnContext,
  basisSchema,
  requirementCheck,
} from './matching.js'

// Signed from the initiating owner's perspective. The worker never needs either private cap.
function cashGap(entries, split = false) {
  const [a, b] = entries.map(({ m }) => m.profile.agent)
  if (
    ![a, b].every(
      (p) =>
        p?.away === true &&
        p.cash === true &&
        p.awayCash === true &&
        Number.isInteger(p.cap) &&
        p.cap > 0 &&
        p.cap <= 1000,
    )
  )
    return 0
  const diff = suggestedAdjustment(entries[0].p, { ...entries[1].p, allowCash: true }, a, b, split)
  return Math.abs(diff) <= b.cap ? diff : 0
}
function meetsFloors([{ p: a }, { p: b }], delta) {
  return a.floor <= b.value - delta && b.floor <= a.value + delta
}
function eligible(a, b) {
  const p = a.m.profile
  return (
    !skipSuggestion(p.agent, b.p) &&
    (p.services || !service(b.p)) &&
    (b.p.method === 'Remote' || miles(p.area, b.m.profile.area) <= p.radius)
  )
}
function interest(a, b) {
  const { wishes, agent } = a.m.profile
  return (
    (wishes?.includes(b.p.id) ? 6 : 0) +
    wishPriority(b.p, agent) +
    (a.p.want === 'Open to offers' && preferenceFor(agent, b.p)?.prefer ? 1 : 0) +
    2 * affinity(a.p.want, b.p)
  )
}
// Legacy opt-ins covered BarterBot only. Little Again needs its own affirmative choice.
const blockedPair = (entries) =>
  entries.some(({ m }) => entries.some(({ m: other }) => m.profile.blocked?.includes(other.id)))
export function sameSitePair(entries) {
  if (blockedPair(entries)) return false
  if (entries.length !== 2 || entries[0].p.site !== entries[1].p.site) return false
  return entries.every(({ m, p }) => {
    const a = m.profile.agent
    return (
      a?.away === true &&
      !p.hidden &&
      p.mode !== 'Cash only' &&
      (p.site === 'littleagain'
        ? a.awayLittle === true && p.cat === 'Baby & kids' && p.method !== 'Remote'
        : !p.site && a.awayBarter !== false)
    )
  })
}
export function partnerPair(entries) {
  return (
    entries.length === 2 &&
    !blockedPair(entries) &&
    entries.filter((e) => e.p.site === 'littleagain').length === 1 &&
    entries.every(
      ({ m, p }) =>
        m.profile.agent?.away === true &&
        m.profile.agent.awayPartner === true &&
        p.cat === 'Baby & kids' &&
        p.method !== 'Remote' &&
        p.mode !== 'Cash only' &&
        !p.hidden,
    )
  )
}
export function pairs(members, held, done, partnerIds = null) {
  const pool = []
  const eligibleOwners = members.filter((m) => m.profile.agent?.away === true && (m.today || 0) < 5)
  const offset = Math.floor(Date.now() / 900000)
  const inventories = eligibleOwners.map((m) =>
    m.profile.mine.filter(
      (p) =>
        ((p.site === 'littleagain' ? m.profile.agent.awayLittle : m.profile.agent.awayBarter !== false) ||
          (partnerIds && m.profile.agent.awayPartner && p.cat === 'Baby & kids' && p.method !== 'Remote')) &&
        !held.has(p.id) &&
        !p.hidden &&
        p.mode !== 'Cash only',
    ),
  )
  // Each eligible owner gets a first listing before anyone gets a second one.
  for (let i = 0; i < 24 && pool.length < 150; i++) {
    let added = false
    for (const [idx, items] of inventories.entries()) {
      if (items.length <= i) continue
      pool.push({ m: eligibleOwners[idx], p: items[(i + offset) % items.length] })
      added = true
      if (pool.length === 150) break
    }
    if (!added) break
  }
  const ranked = []
  for (let i = 0; i < pool.length; i++)
    for (let j = i + 1; j < pool.length; j++) {
      const a = pool[i],
        b = pool[j]
      if (a.m.id === b.m.id || !!a.m.profile.demo !== !!b.m.profile.demo) continue
      const cross = a.p.site !== b.p.site
      if (!cross && !sameSitePair([a, b])) continue
      if (cross && (!partnerPair([a, b]) || ![a, b].every(({ p }) => partnerIds?.(p)))) continue
      const key = [a.p.id, b.p.id].sort().join('/')
      if (done.has(key) || !eligible(a, b) || !eligible(b, a)) continue
      if (
        !meetsFloors([a, b], 0) &&
        !meetsFloors([a, b], cashGap([a, b])) &&
        !meetsFloors([a, b], cashGap([a, b], true))
      )
        continue
      const slots = windows.filter((w) => [a, b].every(({ m }) => ['Flexible', w].includes(m.profile.hours)))
      if (!slots.length) continue
      const x = interest(a, b),
        y = interest(b, a)
      // Require a saved item, a wishlist hit, an explicit preference on an open request or at least half the request.
      if (Math.max(x, y) < 1) continue
      const fewer = (a.m.opens || 0) - (b.m.opens || 0)
      const entries = x >= 1 && (y < 1 || fewer < 0 || (fewer === 0 && x >= y)) ? [a, b] : [b, a]
      ranked.push({
        key,
        entries,
        slots,
        least: Math.min(a.m.today || 0, b.m.today || 0),
        total: (a.m.today || 0) + (b.m.today || 0),
        recent: (a.m.week || 0) + (b.m.week || 0),
        last: Math.max(Date.parse(a.m.last_at) || 0, Date.parse(b.m.last_at) || 0),
        score:
          x +
          y -
          feedbackPenalty(a.m.profile.agent, b.p) -
          feedbackPenalty(b.m.profile.agent, a.p) +
          ratingBoost(a.m.profile.agent, b.m.reputation) +
          ratingBoost(b.m.profile.agent, a.m.reputation) +
          Math.min(a.p.value, b.p.value) / Math.max(a.p.value, b.p.value),
      })
    }
  return ranked.sort(
    (a, b) =>
      a.least - b.least || a.total - b.total || a.recent - b.recent || a.last - b.last || b.score - a.score,
  )
}
export function packet({ entries, slots }, job) {
  const gap = cashGap(entries)
  const half = cashGap(entries, true)
  const split = meetsFloors(entries, half) ? half : 0
  return {
    job,
    ...(entries.every(({ p }) => p.site === 'littleagain') ? { little: true } : {}),
    ...(partnerPair(entries)
      ? { networks: entries.map(({ p }) => ({ name: p.site || 'barterbot', id: p.id })) }
      : {}),
    ...(gap || split ? { swapAllowed: meetsFloors(entries, 0) } : {}),
    ...(gap ? { gap } : {}),
    ...(split ? { split } : {}),
    slots,
    openingSlots: windows.filter((w) => ['Flexible', w].includes(entries[0].m.profile.hours)),
    seats: entries.map(({ m, p, clarified }, i) => {
      const requirement = clarified?.requirement || requirementCheck(p.want, entries[1 - i].p)
      const { id, ...details } = brief(p)
      return {
        listing: details,
        ...(requirement ? { requirement } : {}),
        wants: p.want,
        style: m.profile.agent.style,
        ...(m.profile.agent.voice ? { voice: m.profile.agent.voice } : {}),
      }
    }),
  }
}
export function outcome(job, entries, turns) {
  const log = []
  const seats = entries.map(({ p, m, clarified }) => ({
    listing: p,
    wants: p.want,
    voice: m.profile.agent.voice,
    requirement: clarified?.requirement,
  }))
  const gap = cashGap(entries)
  let delta = 0
  let time,
    agreed = false
  const options = windows.filter((w) => entries.every(({ m }) => ['Flexible', w].includes(m.profile.hours)))
  const openingSlots = windows.filter((w) => ['Flexible', w].includes(entries[0].m.profile.hours))
  if (!options.length || !Array.isArray(turns) || !turns.length || turns.length > 4) throw Error('Incomplete')
  for (const [i, t] of turns.entries()) {
    const choices = [
      ['offer', 'decline'],
      ['accept', 'counter', 'decline'],
      ['accept', 'counter', 'decline'],
      ['accept', 'decline'],
    ][i]
    if (
      !choices.includes(t.action) ||
      !(i === 0 ? openingSlots : options).includes(t.slot) ||
      (t.fit === 'unrelated' && t.action !== 'decline') ||
      typeof t.reason !== 'string' ||
      !t.reason.trim() ||
      t.reason.length > 700
    )
      throw Error('Invalid')
    const next = t.adjustment ?? 0
    const lastBid = i === 2 && t.action === 'counter'
    // Both endpoints have passed both caps and floors. A strict interior
    // price is safe only for that exchange, with the same direction and time.
    if (lastBid && (!next || t.slot !== time || next !== compromise(turns[0].adjustment ?? 0, delta)))
      throw Error('Invalid compromise')
    if (
      (!lastBid && t.action !== 'accept' && next !== 0 && next !== gap && next !== cashGap(entries, true)) ||
      (t.action === 'decline' ? next !== 0 : !meetsFloors(entries, next))
    )
      throw Error('Cash terms')
    const changedTime = time !== t.slot,
      changedCash = next !== delta
    if (
      (t.action === 'counter' && !changedTime && !changedCash) ||
      (t.action === 'accept' && (changedTime || changedCash))
    )
      throw Error('Terms changed')
    delta = next
    agreed = t.action === 'accept'
    if ((agreed || t.action === 'decline') !== (i === turns.length - 1)) throw Error('Order')
    time = t.slot
    // Rebuild from current, authorized listing data instead of trusting worker prose.
    const structured = t.source === 'structured' && basisSchema.enum.includes(t.basis)
    const text = explainTurn(seats, turns, i)
    const rewritten =
      t.action === 'decline' &&
      t.rewritten === true &&
      t.line === text &&
      (structured || (t.source === 'rules' && t.fit === 'unrelated')) &&
      !turnContext(seats, turns, i).requirement
    log.push({
      round: i >= 2 ? 2 : 1,
      owner: i % 2 ? entries[1].m.id : 0,
      decision: { offer: 'offer', counter: 'counter', accept: 'recommend', decline: 'decline' }[t.action],
      label: { offer: 'Proposed', counter: 'Counteroffer', accept: 'Recommended', decline: 'Walked away' }[
        t.action
      ],
      terms:
        t.action === 'decline'
          ? ''
          : (t.action === 'counter' && changedTime ? turns[0].slot + ' → ' : '') +
            time +
            (delta
              ? ' · You ' + (delta > 0 ? 'add' : 'receive') + ' $' + Math.abs(delta) + ' at pickup'
              : gap || cashGap(entries, true)
                ? ' · Items only'
                : ''),
      text,
      ...(structured ? { basis: t.basis } : {}),
      source: structured ? 'structured' : 'rules',
      ...(rewritten ? { rewritten: true } : {}),
      wording:
        rewritten || (structured && t.line === text)
          ? 'generated'
          : t.action === 'decline' && text.startsWith('No swap.')
            ? 'summary'
            : 'standard',
    })
  }
  const snapshot = entries.map(({ m, p }, i) => {
    const { floor, ...item } = p
    return { ...item, area: m.profile.area, name: m.profile.name, owner: i ? m.id : 0 }
  })
  return {
    key: job,
    agentName: entries[0].m.profile.agent.name,
    away: true,
    ...(partnerPair(entries)
      ? { partner: true, model: 'BarterBot × Little Again · Hosted while away · GPT-4.1 nano' }
      : { model: (entries[0].p.site ? 'Little Again · ' : '') + 'While away · GPT-4.1 nano' }),
    log,
    route: true,
    snapshot,
    time: Date.now(),
    ids: snapshot.map((p) => p.id),
    target: snapshot[1].id,
    round: log.at(-1).round,
    agreed,
    adjustment: agreed ? delta : 0,
    window: agreed ? time : '',
    status: agreed ? 'Review' : 'No match',
  }
}
