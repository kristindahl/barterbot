import { affinity } from './matching.js'
import { request } from './exchange.js'
// This route scores the meaning of the request against the actual items, then
// applies availability and price constraints. Its descriptions are templates.
export async function semantic(data, schema, signal, guestPreview = false) {
  if (data.available) {
    const window = data.available[0]
    return {
      decision: 'revise',
      window,
      message: 'The shared opening is ' + window + '. The items stay the same.',
    }
  }
  const options = data.options ||
    data.offeredObjects || [{ object: data.offeredToMe, value: data.incomingValue }]
  const want = data.want || data.request || data.myRequest
  const asking = data.giving?.value || data.desiredValue || data.myAskingValue
  const names = options.map((p) => p.title || p.object)
  const scores = guestPreview
    ? names.map((title) => affinity(want, { title }))
    : (await request({ action: 'rank', want, options: names })).scores
  signal?.throwIfAborted()
  if (!scores.every(Number.isFinite) || scores.length !== options.length)
    throw Error('The matching model is unavailable.')
  const open = want === 'Open to offers'
  const ranked = options
    .map((p, i) => {
      const value = p.value + (p.cashToTarget || 0)
      const fit = Math.min(value, asking) / Math.max(value, asking)
      const score = scores[i] + (open ? 0.14 : 0.025) * fit + (p.saved ? 0.035 : 0)
      return { p, score, relevant: open || scores[i] >= 0.82 }
    })
    .sort((a, b) => b.score - a.score)
  const best = ranked.find((row) => row.relevant)
  if (data.options)
    return {
      id: best?.p.id || 'none',
      message: best
        ? 'Best match for your request: ' + best.p.title + '.'
        : 'No close match for your request.',
    }
  if (data.offeredObjects)
    return {
      fit: open ? 'open_request' : 'requested',
      route: best?.p.code || 'none',
      window: data.allowedTimes[0],
      message: best ? 'Propose ' + best.p.object + ' in return.' : 'No suitable offer for this owner.',
    }
  const window = schema.window.enum[0]
  const conflict = schema.decision.enum.includes('counter')
  const recommend =
    best && data.incomingValue >= asking * ({ Firm: 0.95, Balanced: 0.75, Flexible: 0.6 }[data.style] || 0.75)
  return {
    window,
    fit: !best ? 'unrelated' : open ? 'open_request' : 'requested',
    decision:
      best && schema.decision.enum.includes('counter_cash')
        ? 'counter_cash'
        : best &&
            schema.decision.enum.includes('counter_split') &&
            data.counter_split?.cash.startsWith('receive')
          ? 'counter_split'
          : !recommend
            ? 'decline'
            : conflict
              ? 'counter'
              : 'recommend',
    message: !recommend
      ? 'The offer falls short on fit or value.'
      : conflict
        ? 'The item fits. Could we meet ' + window + ' instead?'
        : data.offeredToMe + ' looks like a fit. The owner still needs to approve.',
  }
}
