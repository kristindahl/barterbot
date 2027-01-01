// Read-only inventory for the published family-swap/1 extension.
// Keep this standalone catalog endpoint independent of the browser bundle.
function pricePoints(gap) {
  const round = (n) => Math.sign(gap) * Math.ceil(Math.abs(n) / 2)
  const half = round(gap)
  return [gap, half, round(half), round(half + gap)]
}
const site = 'barterbot'
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (!['GET', 'POST'].includes(req.method)) return res.status(405).end()
  const review = req.method === 'POST'
  const { protocol, id, value, slot, receive } = req.body || {}
  const times = ['Saturday morning', 'Sunday afternoon', 'Weekday evening']
  if (
    review &&
    (protocol !== 'family-review/1' ||
      typeof id !== 'string' ||
      id.length !== 36 ||
      !Number.isSafeInteger(value) ||
      value < 1 ||
      value > 999999 ||
      !Number.isInteger(receive) ||
      Math.abs(receive) > 1000 ||
      (slot !== null && !times.includes(slot)))
  )
    return res.status(400).end()
  const r = await fetch('https://project-ref.invalid/functions/v1/market', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'browse', site }),
    redirect: 'error',
    signal: AbortSignal.timeout(9000),
  })
  if (!r.ok) return res.status(503).end()
  const { market } = await r.json()
  const fields =
    'id title value method area condition kind size brand want desc cat style voice allowCash hours mode demo photos'.split(
      ' ',
    )
  const items = market
    .filter(
      (p) =>
        p.cat === 'Baby & kids' &&
        p.mode !== 'Cash only' &&
        p.method !== 'Remote' &&
        (p.site || 'barterbot') === site,
    )
    .map((p) => Object.fromEntries(fields.map((k) => [k, p[k]])))
  if (review) {
    const listing = items.find((p) => p.id === id)
    if (
      !listing ||
      (receive && (!listing.allowCash || !pricePoints(listing.value - value).includes(receive)))
    )
      return res.status(409).end()
    const available = times.includes(listing.hours) ? [listing.hours] : times
    const canMeet = slot === null || available.includes(slot)
    // A public, stateless quote. The caller enforces both owners' private policies.
    return res.status(200).json({
      site,
      protocol,
      listing,
      net: value + receive - listing.value,
      times: slot && canMeet ? [slot] : available,
      canMeet,
    })
  }
  res.status(200).json({ site, protocol: 'family-swap/1', items })
}
