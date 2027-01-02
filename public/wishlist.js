import { affinity, wishMatch, miles, skipSuggestion, service, requirementCheck } from './matching.js'
import { request } from './exchange.js'
import { sites, child } from './partner.js'
import { briefImage } from './review.js'
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const button = (action, label, cls = '') =>
  `<button type="button" class="wish-action ${cls}" data-do="${action}">${label}</button>`
const conditions = ['Fair', 'Good', 'Excellent', 'Like new', 'New']
const site = (p) => p.site || 'barterbot'
export function changeWish(agent, index, data) {
  const wishlist = [...agent.wishlist]
  const old = wishlist[index]
  let details = (agent.wishDetails || []).filter((r) => r.term !== old && wishlist.includes(r.term))
  if (index !== -1 && !old) throw Error('Reopen your wishlist and try again.')
  if (!data) {
    if (!old) throw Error('Choose a saved item.')
    wishlist.splice(index, 1)
  } else {
    const term = data.term.trim(),
      size = data.size.trim(),
      brand = data.brand.trim(),
      condition = data.condition
    const alternatives = [
      ...new Set(
        data.alternatives
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    ]
    if (
      !term ||
      term.includes(',') ||
      term.length > 50 ||
      size.length > 32 ||
      brand.length > 40 ||
      (size && !/[\p{L}\p{N}]/u.test(size)) ||
      (condition && !conditions.includes(condition)) ||
      alternatives.length > 4 ||
      alternatives.some((t) => t.length > 50)
    )
      throw Error('Enter one item and up to four alternatives, each up to 50 characters.')
    if (wishlist.some((v, i) => i !== index && v.toLowerCase() === term.toLowerCase()))
      throw Error('That item is already on your wishlist.')
    if (old) wishlist[index] = term
    else wishlist.push(term)
    if (wishlist.length > 12) throw Error('You can save 12 items. Remove one to make room.')
    if (size || brand || condition || alternatives.length)
      details.push({ term, brand, size, condition, alternatives })
  }
  return {
    ...agent,
    wishlist,
    wishDetails: details,
    watch: wishlist.length > 0 && (data ? !!data.watch : agent.watch),
  }
}
export function wishForm(agent, index) {
  const term = agent.wishlist[index],
    r = agent.wishDetails?.find((x) => x.term === term)
  return `<form id="wish-entry" class="setup-form" data-index="${index}">
  <label>What are you looking for?<input required maxlength="50" name="term" value="${esc(term)}" placeholder="Running shoes"></label>
  <div class="setup-pair"><label>Preferred brand<input name="brand" maxlength="40" placeholder="Any" value="${esc(r?.brand)}"></label>
  <label>Size<input name="size" maxlength="32" placeholder="Any" value="${esc(r?.size)}"></label></div>
  <label>Minimum condition<select name="condition"><option value="">Any condition</option>${conditions.map((c) => '<option ' + (r?.condition === c ? 'selected' : '') + '>' + c + '</option>').join('')}</select></label>
  <label>Other items you’d accept<input maxlength="206" name="alternatives" value="${esc(r?.alternatives.join(', '))}" placeholder="Trail shoes, trainers"></label>
  <small>Separate up to four alternatives with commas. Size and condition apply to all of them. Preferred brands appear first.</small>
  <label class="setup-away"><input name="watch" type="checkbox" ${agent.watch ? 'checked' : ''}>Notify me about new matches for my whole wishlist</label>
  <small>Private across both sites. New matches appear in Notifications. Saving a wish never sends an offer.</small>
  <div role="alert"></div><button class="setup-start">${term ? 'Save changes' : 'Add to wishlist'}</button>
  ${term ? button('wish-remove:' + index, 'Remove item', 'remove') : ''}${button('wish-board', 'Back to wishlist')}</form>`
}
export function possibleOffer(p, own, u) {
  return own
    .flatMap((g) => {
      if (
        g.hidden ||
        g.mode === 'Cash only' ||
        g.floor > p.value ||
        (site(g) !== site(p) && !(child(g) && child(p)))
      )
        return []
      if (
        g.method !== 'Remote' &&
        p.method !== 'Remote' &&
        p.hours &&
        p.hours !== 'Flexible' &&
        u.hours !== 'Flexible' &&
        u.hours !== p.hours
      )
        return []
      const open = !p.want || p.want === 'Open to offers'
      if (!open && (affinity(p.want, g) < 0.5 || requirementCheck(p.want, g)?.state === 'conflict')) return []
      if (
        g.want &&
        g.want !== 'Open to offers' &&
        (affinity(g.want, p) < 0.5 || requirementCheck(g.want, p)?.state === 'conflict')
      )
        return []
      return [{ g, open, gap: Math.abs(g.value - p.value) }]
    })
    .sort((a, b) => a.gap - b.gap)[0]
}
function matchRow(p, hit, u, own, little) {
  const offer = possibleOffer(p, own, u)
  const why = [
    hit.match !== hit.term ? 'Alternative for “' + hit.term + '”' : 'Matches “' + hit.term + '”',
    hit.preferred && 'preferred brand',
    p.size && 'size ' + p.size,
    p.condition,
  ]
    .filter(Boolean)
    .join(' · ')
  const local = site(p) === (little ? 'littleagain' : 'barterbot')
  const link = (local ? '/?from=wishlist' : sites[site(p)].origin + '/') + '#listing-' + p.id
  const reason = offer
    ? 'Consider offering ' +
      offer.g.title +
      '. ' +
      (offer.open ? 'The owner is open to offers.' : 'They’re looking for “' + p.want + '”.')
    : p.want === 'Open to offers'
      ? 'Open to offers.'
      : 'Looking for “' + p.want + '”.'
  return `<article class="wish-result">${briefImage(p)}<div><small>${sites[site(p)].brand} · ${esc(p.area)}</small><a href="${esc(link)}" ${local ? '' : 'target="_blank" rel="noopener noreferrer"'}>${esc(p.title)} · $${esc(p.value)} ↗</a><p>${esc(why)}</p><p>${esc(reason)}</p></div></article>`
}
export async function wishBoard(u, own, little, alert) {
  const a = u.agent || { wishlist: [] }
  const catalog = a.wishlist.length
    ? (
        await Promise.all(['barterbot', 'littleagain'].map((site) => request({ action: 'browse', site })))
      ).flatMap((r) => r.market)
    : []
  const nearby = catalog.filter(
    (p) =>
      !p.sample &&
      !!p.demo === !!u.demo &&
      !p.hidden &&
      p.mode !== 'Cash only' &&
      (u.services || !service(p)) &&
      !skipSuggestion(a, p) &&
      (p.method === 'Remote' || miles(u.area, p.area) <= u.radius),
  )
  const rows = a.wishlist
    .map((term, i) => {
      const r = a.wishDetails?.find((r) => r.term === term)
      const summary = [
        r?.brand && r.brand + ' preferred',
        r?.size && 'Size ' + r.size,
        r?.condition && r.condition + ' or better',
        r?.alternatives.length && 'Also ' + r.alternatives.join(', '),
      ]
        .filter(Boolean)
        .join(' · ')
      const found = nearby
        .map((p) => ({ p, hit: wishMatch(p, a, term) }))
        .filter((x) => x.hit)
        .sort(
          (x, y) =>
            Number(y.p.id === alert?.key) - Number(x.p.id === alert?.key) ||
            Number(y.hit.preferred) - Number(x.hit.preferred) ||
            miles(u.area, x.p.area) - miles(u.area, y.p.area),
        )
      return {
        focus: found.some((x) => x.p.id === alert?.key),
        html: `<section class="wish-group"><div class="wish-heading"><h3>${esc(term)}</h3>${button('wish-edit:' + i, 'Edit')}</div>${summary ? '<small>' + esc(summary) + '</small>' : ''}
   ${found.length ? found.map(({ p, hit }) => matchRow(p, hit, u, own, little)).join('') : '<p>No matches in range yet.</p>'}</section>`,
      }
    })
    .sort((x, y) => Number(y.focus) - Number(x.focus))
  return `<div class="wish-board"><p>Private to you · Both sites · Within ${u.radius} miles of ${esc(u.area)} or remote</p>
 <div class="wish-heading">${a.wishlist.length < 12 ? button('wish-edit:-1', '+ Add item', 'filled') : ''}${rows.length ? button('wish-toggle', a.watch ? 'Turn alerts off' : 'Turn alerts on') : ''}</div>
 ${alert && !rows.some((r) => r.focus) ? '<p>This match is no longer available.</p>' : ''}
 ${rows.map((r) => r.html).join('') || '<h3>What would you love to find?</h3><p>Save a wish now, even if you have nothing listed. Your agent can suggest what to offer later.</p>'}
 <small>Suggestions use listing details and your preferences. Both people decide whether to trade.</small></div>`
}
export function personal(u, agent, items, sessions, alerts, digest) {
  const first = u.name?.trim().split(/\s+/)[0]
  const name = first && !/[_@]/.test(first) ? ', ' + esc(first) : ''
  const unread = alerts.filter((e) => e.wish).length
  const passed = sessions.filter((t) => !t.demo && t.status === 'No match')
  const tips = items
    .flatMap((p) => {
      const misses = passed.filter((t) => t.ids?.[0] === p.id).length
      if (sessions.some((t) => t.ids?.[0] === p.id && (t.status === 'Review' || t.room))) return []
      const tip =
        !p.want || p.want === 'Open to offers'
          ? 'Name something you’d take in return so your agent can narrow the search.'
          : !service(p) && !p.size && ['Clothes', 'Gear'].includes(p.kind)
            ? 'Add a size so people can tell if it fits.'
            : (p.desc || '').length < 32
              ? service(p)
                ? 'Explain what you’ll deliver and how long it takes.'
                : 'Describe the condition and any visible wear so people know what to expect.'
              : p.photos?.length === 1
                ? 'Add a close-up of a detail people often ask about.'
                : misses
                  ? 'Check your trade request and mention an alternative you’d accept.'
                  : ''
      return tip ? [{ p, tip, misses }] : []
    })
    .sort((a, b) => b.misses - a.misses)
  const top = tips[0]
  return `<div class="personal"><div>${digest ? '' : '<strong>Welcome back' + name + '.</strong>'} ${unread ? unread + ' new wishlist match' + (unread === 1 ? '' : 'es') + '.' : agent.wishlist.length ? esc(agent.name) + ' can check both sites for ' + esc(agent.wishlist[0]) + '.' : 'Tell ' + esc(agent.name) + ' what you’d like to find.'}</div>
 ${button('wish-board', 'Open wishlist →', 'filled')}</div>
 ${top ? `<details class="wish-tip"><summary>Listing tip · ${esc(top.p.title)}</summary><p>${top.misses ? 'No match in ' + top.misses + ' saved search' + (top.misses === 1 ? '' : 'es') + '. ' : ''}${esc(top.tip)}</p>${button('edit:' + top.p.id, 'Edit listing')}</details>` : ''}`
}

export async function manageWish(key, arg, { u, agent, own, little, alerts, save, show, read }, form) {
  if (key === 'wish-edit') return show(+arg === -1 ? 'Add an item' : 'Edit wish', wishForm(agent, +arg))
  const alert = alerts.find((e) => e.wish && e.key === arg)
  if (key !== 'wish-board') {
    if (key === 'wish-remove' && !confirm('Remove this item from your wishlist?')) return
    const next = key === 'wish-toggle' ? { ...agent, watch: !agent.watch } : changeWish(agent, +arg, form)
    await save(next)
    u = { ...u, agent: next }
  }
  const html = await wishBoard(u, own, little, alert)
  show('My wishlist', html)
  if (alert) {
    await request({ action: 'readWish', listing: alert.key, found: alert.version })
    read(alert)
  }
}
