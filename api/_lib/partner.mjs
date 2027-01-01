import { market } from './worker.mjs'
// The standing grant covers only these origins and read-only operations.
// A manifest cannot redirect traffic, change inference, or install code.
const roots = {
  barterbot: 'https://barterbot-market.vercel.app',
  littleagain: 'https://little-again-swap.vercel.app',
}
const protocol = 'family-review/1'
async function read(name, path, data) {
  const url = roots[name] + path
  const r = await fetch(url, {
    method: data ? 'POST' : 'GET',
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    cache: 'no-store',
    ...(data ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {}),
    signal: AbortSignal.timeout(10000),
  })
  if (!r.ok || !r.headers.get('content-type')?.includes('application/json'))
    throw Error('Partner unavailable')
  const content = await r.text()
  if (content.length > (path === '/api/family' ? 4000000 : 512000)) throw Error('Partner response too large')
  return JSON.parse(content)
}
async function inventory(name, other) {
  const manifest = await read(name, '/agent-manifest.json')
  const networks = manifest.networks.filter((n) => n.name === name)
  const path = '/' + name + '.network.json'
  if (
    networks.length !== 1 ||
    networks[0].hocon !== '.' + path ||
    manifest.peer_policy?.mode !== 'open' ||
    manifest.peer_policy.deny_origins?.includes(roots[other]) ||
    (manifest.allowed_peers?.length && !manifest.allowed_peers.includes(roots[other]))
  )
    throw Error('Binding denied')
  const [network, links] = await Promise.all([read(name, path), read(name, '/links.json')])
  const c = network.exchange,
    h = c?.hosted,
    front = networks[0].front_man
  if (
    network.metadata?.name !== name ||
    network.metadata.front_man !== front ||
    !network.tools.find((t) => t.name === front)?.tools?.includes('scout') ||
    !network.tools.find((t) => t.name === 'scout')?.tools?.includes(other) ||
    links.networks?.[name]?.[other] !== roots[other] + '/' + other ||
    c?.protocol !== 'family-swap/1' ||
    c.category !== 'Baby & kids' ||
    c.catalog !== '/api/family' ||
    c.rounds !== 2 ||
    c.directOnly !== true ||
    c.approval !== 'both' ||
    h?.protocol !== protocol ||
    h.review !== c.catalog ||
    h.maxTurns !== 3 ||
    h.effect !== 'read' ||
    h.consent !== 'both'
  )
    throw Error('Incompatible hosted network')
  const { site, protocol: version, items } = await read(name, c.catalog)
  if (site !== name || version !== c.protocol || !Array.isArray(items) || items.length > 5000)
    throw Error('Invalid catalog')
  return items
    .filter(
      (p) =>
        p.cat === c.category &&
        p.mode !== 'Cash only' &&
        p.method !== 'Remote' &&
        /^[0-9a-f-]{36}$/.test(p.id),
    )
    .map((p) => name + '/' + p.id)
}
export async function discoverPartners() {
  return (
    await Promise.all([inventory('barterbot', 'littleagain'), inventory('littleagain', 'barterbot')])
  ).flat()
}
export async function partnerReview(work, i, last) {
  const { name, id } = work.networks[i % 2]
  const own = work.seats[i % 2],
    incoming = work.seats[1 - (i % 2)].listing
  if (
    !Object.hasOwn(roots, name) ||
    !(await market('away', { action: 'partnerTurn', job: work.job })).allowed
  )
    throw Error('Consent changed')
  // No owner identity, token, limits, wishlist, or unpublished terms leave the worker.
  const receive = (i % 2 ? 1 : -1) * (last?.adjustment || 0)
  const slot = last?.slot || null
  const reply = await read(name, '/api/family', { protocol, id, value: incoming.value, slot, receive })
  const p = reply.listing
  if (
    reply.protocol !== protocol ||
    reply.site !== name ||
    p?.id !== id ||
    p.want !== own.wants ||
    p.style !== own.style ||
    p.voice !== own.voice ||
    !Object.entries(own.listing).every(([k, v]) => p[k] === v) ||
    reply.net !== incoming.value + receive - own.listing.value ||
    !Array.isArray(reply.times) ||
    reply.canMeet !== (!slot || work.slots.includes(slot))
  )
    throw Error('Partner terms changed')
  return reply
}
