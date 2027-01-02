import { request } from './exchange.js'
import { hasContact } from './matching.js'
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const norm = (s) =>
  String(s || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
export function duplicate(p, others) {
  return others.find(
    (x) =>
      x.id !== p.id &&
      !x.hidden &&
      x.owner === p.owner &&
      norm(x.title) === norm(p.title) &&
      (Number(x.value) === Number(p.value) || (norm(p.desc).length >= 20 && norm(p.desc) === norm(x.desc))),
  )
}
export function checkListing(fields, items, id) {
  if (hasContact(fields))
    throw Error(
      'Remove phone numbers and email addresses from public listing text. Use Messages to arrange a pickup.',
    )
  const other = duplicate(
    { ...fields, id, owner: 0 },
    items.map((p) => ({ ...p, owner: 0 })),
  )
  return (
    !other ||
    confirm(
      'You already have a similar listing on ' +
        (other.site === 'littleagain' ? 'Little Again' : 'BarterBot') +
        '. Publish this as a separate item?',
    )
  )
}
export const publishNote =
  '<small class="publish-note">Your listing, photos and general area are public. Leave out addresses, contact details and personal information. Your minimum stays private.</small>'
export function warning(p, items) {
  const text = [p.title, p.desc, p.want].join(' ')
  const reason =
    /\b(?:verification (?:code|number)|gift cards?|wire transfer|pay (?:a )?deposit|deposit (?:first|required)|pay (?:in advance|up ?front)|send (?:me )?(?:money|a code))\b/i.test(
      text,
    )
      ? 'This listing mentions payment or verification outside the usual exchange. Never send a code or pay before inspecting the item.'
      : duplicate(p, items)
        ? 'This owner has another similar listing. Ask which item is available before arranging pickup.'
        : ''
  return reason ? '<p class="trade-warning"><strong>Check before trading</strong> ' + reason + '</p>' : ''
}
export const blockCopy =
  'This hides your listings from each other while signed in and stops new offers, messages and agent matches across both sites. Public listings can still be seen signed out. Existing trades stay on record. Cancel any pending exchange separately.'
export async function blockMember(data, name) {
  if (!confirm('Block ' + name + '?\n\n' + blockCopy)) return false
  await request({ action: 'block', ...data })
  return true
}
export async function safetyAction(action, id, show, classes, find) {
  if (action === 'block') {
    const p = find(id)
    if (!p) throw Error('This listing is unavailable.')
    if (await blockMember({ owner: p.owner }, p.name)) location.reload()
    return
  }
  if (action === 'unblock') {
    if (!confirm('Allow contact and agent matches again on both sites?')) return
    await request({ action: 'unblock', owner: id })
    location.reload()
    return
  }
  const people = await request({ action: 'blocks' })
  show(
    'Blocked members',
    `<p>${blockCopy}</p><div class="block-list">${people.map((p) => `<div><strong>@${esc(p.handle)}</strong><button class="${classes}" data-do="unblock:${esc(p.owner)}">Unblock</button></div>`).join('') || '<p>You haven’t blocked anyone.</p>'}</div>`,
  )
}
export function listingReport(p) {
  return `<p>${esc(p.title)} · ${esc(p.name)}</p><form id="safety-report" data-item="${esc(p.id)}"><label>Reason<select name="reason"><option>Safety</option><option>Spam</option><option>Misleading listing</option><option>Harassment</option><option>Other</option></select></label>
 <label>What happened?<textarea name="details" required maxlength="1200" rows="4"></textarea></label><small>Only the marketplace operator receives this report. It won’t block this member.</small><button class="solid">Submit report</button></form>`
}
export const pickup = `<details class="pickup-guide"><summary>Choose a public pickup spot</summary>
 <p>Try a designated exchange zone or a busy, staffed place during daylight. Check the location’s hours and rules before you go. You can suggest a landmark in Messages without giving out your home address.</p>
 <p>Inspect the item before paying. Never share verification codes. If something feels wrong, leave and report it.</p>
 <p>In Boston, see <a href="https://police.boston.gov/2025/12/11/reminder-to-the-public-to-utilize-safe-exchange-zones-located-inside-of-boston-police-stations-7/" target="_blank" rel="noreferrer">police station exchange zones ↗</a>.</p></details>`
