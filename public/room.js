import { blockMember, pickup } from './safety.js'
import { similarItem } from './matching.js'
import { teach, rememberSimilar } from './learning.js'
import { byline, reputationPanel, tagPicker } from './reputation.js'
import { request, token as authToken } from './exchange.js'
const $ = (s) => document.querySelector(s),
  esc = (x) => String(x).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
if (!authToken()) location.replace('./#login')
const token = location.hash.slice(1)
let learned = false
let state,
  adjustment = 0,
  version = 0,
  busy = false
const btn = (a, t, cl = 'outline') => `<button class="${cl} wide" data-action="${a}">${t}</button>`
function display({ room: r, seat }) {
  if (r.version < version) return
  if (!r.reputations && state && !r.closed) {
    r.reputations = state.r.reputations
    r.reviewed = state.r.reviewed
  }
  if (
    r.version === version &&
    r.contactClosed === state?.r.contactClosed &&
    JSON.stringify(r.blockedSeats) === JSON.stringify(state?.r.blockedSeats) &&
    r.detailState === state?.r.detailState &&
    JSON.stringify(r.reputations) === JSON.stringify(state?.r.reputations) &&
    JSON.stringify(r.reviewed) === JSON.stringify(state?.r.reviewed) &&
    r.reviewUntil > Date.now() === state?.open
  )
    return
  state = { r, seat, open: r.reviewUntil > Date.now() }
  version = r.version
  $('#send button').disabled = !!r.closed || !!r.contactClosed
  adjustment = r.adjustment || 0
  const name = (k) => esc(r.names[k]),
    waiting = r.status === 'Awaiting approval',
    reserved = r.status === 'Reserved',
    done = r.status === 'Completed'
  $('.brand').href = r.window ? './#trades' : './#inbox'
  $('#role').textContent = 'Participating as ' + r.names[seat]
  $('#thread').textContent = r.window ? 'Group messages' : 'Ask the owner'
  const intro = r.window
    ? `<div class="flow">${['Review', 'Arrange handoff', 'Complete'].map((label, k) => '<b class="' + (k === (waiting ? 0 : done ? 2 : 1) ? 'now' : '') + '">' + label + '</b>').join('')}</div>
 <div class="callout">${r.cash ? '$' + r.cash + ' cash at pickup · ' + name(0) + ' pays ' + name(1) : esc(r.window) + ' · proposed window'}</div>`
    : ''
  const extra = r.adjustment
    ? '<div class="cash-note"><strong>Cash adjustment</strong><p>' +
      name(r.adjustment > 0 ? 0 : 1) +
      ' pays ' +
      name(r.adjustment > 0 ? 1 : 0) +
      ' $' +
      Math.abs(r.adjustment) +
      ' at pickup, in addition to the swap. Confirm receipt only after the full exchange.</p></div>'
    : ''
  const rows = r.items
    .map(
      (item, j) =>
        `<div class="handoff"><div><small>${r.cash ? name(1) + ' → ' + name(0) : r.window ? name(j) + ' → ' + name((j + 1) % r.names.length) : 'Listed by ' + name(1)} · ${esc(item.method)}</small><strong>${esc(item.title)}</strong><details><summary>Listing details</summary><p>${esc(item.detail)}</p></details></div><strong>${r.cash ? 'Asking ' : ''}${esc(item.value)}</strong></div>`,
    )
    .join('')
  const score = (k) => {
    if (k === seat || r.closed || !r.reputations?.[k]) return ''
    const role = r.cash ? (k === 0 ? 'buyer' : 'seller') : r.window ? 'trader' : null
    return `<button class="rep-link" data-rating="${k}">${byline(r.reputations[k], role)} · Reviews ›</button>`
  }
  let controls =
    !r.window && !r.closed ? `<div class="seat"><b>${name(1 - seat)}</b>${score(1 - seat)}</div>` : ''
  if (r.window && !r.closed && !['Expired', 'Cancelled'].includes(r.status)) {
    controls = r.names
      .map(
        (_, k) =>
          `<div class="between seat"><b>${name(k)}${k === seat ? ' (you)' : ''}</b><small>${r.received.includes(k) ? 'Received' : r.approved.includes(k) ? 'Approved' : 'Awaiting approval'}</small>${score(k)}</div>`,
      )
      .join('')
    if (waiting)
      controls +=
        '<p>All participants must approve by <strong>' +
        new Date(r.expires || r.time + 172800000).toLocaleString() +
        '</strong>. After that, the listings are released.</p>'
    if (waiting && !r.contactClosed)
      controls +=
        (r.cash
          ? '<p>The seller must accept the offer. No money has changed hands through BarterBot.</p>'
          : '<p>Each owner must approve before the exchange is reserved. Want different terms? Discuss them here, then decline or cancel and start a new offer. Messages never change this offer.</p>') +
        (r.approved.includes(seat) ? '' : btn('approve', 'Approve these terms', 'primary'))
    if (reserved)
      controls +=
        (r.cash
          ? '<p>Arrange pickup in chat. Check the item and pay in person. Only confirm after receiving ' +
            (seat === 0 ? 'the item' : 'the cash') +
            '.</p>'
          : '<p>Agree on a date and handoff in chat. Confirm only after receiving your item or service.</p>') +
        (r.received.includes(seat)
          ? ''
          : btn(
              'receive',
              r.cash
                ? seat === 0
                  ? 'I received the item'
                  : 'I received $' + r.cash
                : r.adjustment
                  ? 'I confirm the full exchange'
                  : 'I received my trade',
              'primary',
            )) +
        btn('issue', 'Pause this exchange')
    if ((waiting || reserved) && !r.received.length)
      controls += btn('withdraw', waiting && !r.approved.includes(seat) ? 'Decline trade' : 'Cancel trade')
    if (r.status === 'On hold')
      controls +=
        '<p>Exchange paused by ' +
        name(r.reporter) +
        '. Discuss the problem here before resuming.</p>' +
        (seat === r.reporter ? btn('resolve', 'Resume exchange') : '')
    if (done) controls += '<p>Everyone has confirmed receipt. This exchange is complete.</p>'
  }
  if (r.status === 'Expired')
    controls =
      '<p>Approval took longer than 48 hours. The listings have been released. Start a new offer to try again.</p>'
  if (r.closed) controls = '<p>This room closed when a member deleted their account.</p>'
  $('#send').hidden = !!r.closed || !!r.contactClosed
  if (!r.closed && done) {
    const remaining = r.names.length - 1 - (r.reviewed?.length || 0)
    controls += state.open
      ? `<p>${remaining ? 'Rate your exchange by ' + new Date(r.reviewUntil).toLocaleString() + '.' : 'Your feedback is saved.'} Reviews appear when both people submit or 14 days after completion.</p>` +
        (remaining ? btn('review', 'Rate this trade') : '')
      : '<p>The 14-day review window has closed.</p>'
  }
  const received = r.items?.[(seat + r.items.length - 1) % r.items.length]
  if ((reserved || done) && !r.cash && !r.closed && similarItem(received, received)) {
    controls +=
      '<div class="personal-choice"><strong>Want more like this?</strong><p>Give items like “' +
      esc(received.title) +
      '” priority in future searches on both sites. Only you can see this preference.</p>' +
      (learned
        ? '<p role="status">Saved. You can undo this in My agent.</p>'
        : btn('prioritize', 'Prioritize similar items')) +
      '</div>'
  }
  const keep = $('#detail-answer')?.value
  if (!r.closed && !r.contactClosed && r.detailState) {
    const waiting = r.detailState === 'Waiting for details'
    const examples = {
      dimensions: '45 inches wide',
      size: '4T',
      compatibility: 'Fits iPhone 15 Pro',
      'age range': '3–5 years',
      condition: 'Excellent',
    }
    controls +=
      '<div class="personal-choice"><strong>' + esc(r.detailState) + ' · ' + esc(r.detailField) + '</strong>'
    if (waiting) {
      controls += '<p>Reply by ' + new Date(r.until).toLocaleString() + '. No item is on hold.</p>'
      if (seat === 1)
        controls +=
          '<p>' +
          esc(r.messages.filter((m) => m.agent).at(-1).text) +
          '</p><label>Answer for the agent<input maxlength="160" id="detail-answer" placeholder="e.g. ' +
          esc(examples[r.detailField]) +
          '"></label><small>Both people see your answer. The AI can use the match result, size, condition or measurements for this swap. Leave out personal details. Chat below stays separate.</small>' +
          btn('answerDetail', 'Send answer to agent', 'primary')
      controls += btn('stopQuestion', seat === 1 ? 'Decline question' : 'Stop this search')
    } else if (r.detailState === 'Ready to resume')
      controls +=
        '<p>The agent will check the answer on its next eligible search. Both people still decide whether to trade.</p>'
    else controls += '<p>This question is closed. You can still chat below.</p>'
    controls += '</div>'
  }
  if (!r.closed) {
    if (r.contactClosed)
      controls =
        '<p class="trade-warning">Contact is unavailable. You can still report a concern and manage an existing handoff.</p>' +
        controls
    else if (r.window && (reserved || waiting)) controls += pickup
    controls += btn('reportRoom', 'Report a participant')
    controls += r.names
      .map((_, i) => (i === seat || r.blockedSeats?.includes(i) ? '' : btn('block:' + i, 'Block ' + name(i))))
      .join('')
  }
  $('#terms').innerHTML = '<h2>' + esc(r.status) + '</h2>' + intro + extra + rows + controls
  if (keep && $('#detail-answer')) $('#detail-answer').value = keep
  $('#conversation').innerHTML =
    r.messages
      .map(
        (m) =>
          `<div class="bubble ${m.seat === seat ? 'self' : ''}"><small>${m.agent ? 'Agent for ' : m.detailReply ? 'Answer from ' : ''}${name(m.seat)} · ${new Date(m.time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</small><p>${esc(m.text)}</p></div>`,
      )
      .join('') || '<p>No messages yet.</p>'
  $('#conversation').scrollTop = $('#conversation').scrollHeight
}
function error(e) {
  $('#toast').textContent = e.message
}
async function refresh() {
  try {
    if (!busy) display(await request({ action: 'read', token }))
  } catch (e) {
    error(e)
  }
}
async function act(action, text) {
  if (busy || !state) return
  busy = true
  try {
    $('#toast').textContent = ''
    const declining =
      action === 'withdraw' &&
      state.r.status === 'Awaiting approval' &&
      !state.r.approved.includes(state.seat) &&
      !state.r.cash
    const r = await request({ action, token, version, text, adjustment })
    display(r)
    if (declining) {
      const i = (r.seat + r.room.items.length - 1) % r.room.items.length
      teach($('dialog'), { ...r.room.items[i], id: r.room.ids[i] }, -adjustment, async (update) => {
        const {
          account: { profile, revision },
        } = await request({ action: 'browse' })
        await request({ action: 'save', revision, profile: { ...profile, agent: update(profile.agent) } })
        $('#toast').textContent = 'Preferences saved.'
      })
    }
    if (action === 'answerDetail' && $('#detail-answer')) $('#detail-answer').value = ''
    if (action === 'message') $('#text').value = ''
  } catch (e) {
    error(e)
  } finally {
    busy = false
  }
}
document.onclick = async (e) => {
  const { action, rating } = e.target.dataset
  if (rating !== undefined) {
    const dialog = $('dialog')
    try {
      const rep = await request({ action: 'reputation', token, subject: Number(rating) })
      if (dialog.open) return
      dialog.innerHTML =
        '<h2>Ratings & reviews</h2>' +
        reputationPanel(state.r.names[rating], rep) +
        btn('dismiss', 'Close', 'outline gap')
      dialog.showModal()
    } catch (err) {
      error(err)
    }
    return
  }
  if (action === 'prioritize' && state && !learned) {
    const { r, seat } = state
    if (r.closed || r.cash || !['Reserved', 'Completed'].includes(r.status)) return
    e.target.disabled = true
    try {
      const item = r.items[(seat + r.items.length - 1) % r.items.length]
      const {
        account: { profile, revision },
      } = await request({ action: 'browse' })
      const agent = rememberSimilar(profile.agent, item, true)
      await request({ action: 'save', revision, profile: { ...profile, agent } })
      learned = true
      e.target.closest('.personal-choice').innerHTML =
        '<p role="status">Saved. You can undo this in My agent.</p>'
    } catch (err) {
      error(err)
      e.target.disabled = false
    }
    return
  }
  if (action === 'answerDetail') {
    const value = $('#detail-answer')?.value.trim()
    if (!value) return $('#detail-answer')?.focus()
    return act('answerDetail', value)
  }
  if (action?.startsWith('block:')) {
    const subject = Number(action.split(':')[1])
    try {
      if (await blockMember({ token, subject }, state.r.names[subject])) await refresh()
    } catch (e) {
      error(e)
    }
    return
  }
  if (action === 'review' || action === 'reportRoom') return feedback(action)
  if (action === 'dismiss') return document.querySelector('dialog').close()
  if (action && confirm(e.target.textContent + '? This updates the room for everyone.')) await act(action)
}
$('#send').onsubmit = (e) => {
  e.preventDefault()
  if ($('#text').value.trim()) act('message', $('#text').value.trim())
}
refresh()
setInterval(() => {
  if (!document.hidden) refresh()
}, 10000)
window.onfocus = refresh

function feedback(action) {
  const { r, seat } = state,
    review = action === 'review',
    dialog = $('dialog')
  const people = r.names
    .map((n, k) =>
      k === seat || (review && r.reviewed?.includes(k))
        ? ''
        : '<option value="' + k + '">' + esc(n) + '</option>',
    )
    .join('')
  dialog.innerHTML =
    '<h2>' +
    (review ? 'Rate this trade' : 'Report a participant') +
    '</h2>' +
    (people
      ? '<form id="feedback"><label>Member<select name="subject">' +
        people +
        '</select></label>' +
        (review
          ? '<label>Rating<select name="stars" required><option value="">Choose a rating</option>' +
            [5, 4, 3, 2, 1].map((n) => '<option value="' + n + '">' + n + ' / 5</option>').join('') +
            '</select></label>' +
            tagPicker() +
            '<small>One review per person. Ratings, tags and comments appear to members once you both submit or on ' +
            new Date(r.reviewUntil).toLocaleString() +
            '. Leave out personal details.</small>'
          : '<label>Reason<select name="reason"><option>Safety</option><option>Harassment</option><option>Spam</option><option>Misleading listing</option><option>Other</option></select></label><small>This goes privately to the operator. It does not pause an exchange. To pause a reserved trade use the separate pause button.</small>') +
        (review ? '<label>Comment (optional)<textarea name="' : '<label>Details<textarea required name="') +
        (review ? 'comment' : 'details') +
        '" maxlength="' +
        (review ? 400 : 1200) +
        '"></textarea></label><p role="alert"></p><button type="submit" class="primary wide">' +
        (review ? 'Submit review' : 'Submit report') +
        '</button></form>'
      : '<p>You’ve reviewed everyone in this trade.</p>') +
    '<button data-action="dismiss" class="wide gap">Close</button>'
  dialog.showModal()
  if (people)
    $('#feedback').onsubmit = async (e) => {
      e.preventDefault()
      const form = e.target
      if (form.inert) return
      const values = new FormData(form)
      const data = Object.fromEntries(values)
      if (review) data.tags = values.getAll('tags')
      form.inert = true
      try {
        await request({ ...data, action, token })
        if (review) {
          const updated = { ...state.r, reviewed: [...(state.r.reviewed || []), Number(data.subject)] }
          display({ room: updated, seat: state.seat })
          await refresh()
        }
        form.innerHTML =
          '<p>' +
          (review
            ? 'Review saved. It appears once you both submit or the review window closes.'
            : 'Report received for private review.') +
          '</p>'
      } catch (err) {
        form.querySelector('[role=alert]').textContent = err.message
      } finally {
        form.inert = false
      }
    }
}
