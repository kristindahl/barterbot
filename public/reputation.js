const esc = (v) => String(v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const labels = { trader: 'Trader', buyer: 'Buyer', seller: 'Seller' }
const nouns = { trader: 'swap', buyer: 'purchase', seller: 'sale' }
const plural = (count, label) => count + ' ' + label + (count === 1 ? '' : 's')
const rating = (r) => '★ ' + r.average.toFixed(1) + ' (' + r.count + ')'
export function byline(rep, role) {
  if (!rep) return ''
  const track = rep.roles[role]
  if (!role) return rep.count ? rating(rep) : 'No reviews yet'
  if (track?.count) return labels[role] + ' · ' + rating(track)
  return labels[role] + ' · No ratings yet' + (rep.count ? ' · Overall ' + rating(rep) : '')
}
export function reputationPanel(name, rep) {
  const since = new Date(rep.joined + '-01T00:00:00Z').toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  const tracks = Object.entries(labels)
    .map(([key, label]) => {
      const track = rep.roles[key]
      return `<div><b>${label}</b><span>${track?.count ? rating(track) : '—'}</span><small>${plural(track?.exchanges || 0, nouns[key])}</small></div>`
    })
    .join('')
  const rows = rep.reviews
    .map(
      (r) => `<article class="feedback-entry">
    <div><strong aria-label="${r.stars} out of 5 stars">${'★'.repeat(r.stars)}</strong> As a ${esc(r.role)}<small>${new Date(r.created).toLocaleDateString()}</small></div>
    ${r.comment ? `<p>${esc(r.comment)}</p>` : ''}
    ${r.tags.length ? `<ul>${r.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
  </article>`,
    )
    .join('')
  return `<div class="reputation">
    <h3>${esc(name)}</h3><small>Member since ${since}</small>
    <div class="rep-score">${rep.count ? `<b>★ ${rep.average.toFixed(1)}</b> ${plural(rep.count, 'verified review')}` : 'No published reviews yet'}</div>
    <div class="rep-roles">${tracks}</div>
    <small>Only completed exchanges count. Reviews appear when both people submit or 14 days after completion.${rep.count > 100 ? ' Showing the latest 100.' : ''}</small>
    ${rows}
  </div>`
}
export function tagPicker() {
  return `<fieldset class="rep-tags"><legend>What stood out? (optional)</legend>${['As described', 'On time', 'Great communication', 'Would trade again'].map((t) => `<label><input type="checkbox" name="tags" value="${t}"><span>${t}</span></label>`).join('')}</fieldset>`
}
