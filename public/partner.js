import { artifact, permitFamily, disconnectFamily } from './runtime/public.js'
import { request } from './exchange.js'
export const sites = {
  barterbot: { name: 'barterbot', brand: 'BarterBot', origin: 'https://barterbot-market.vercel.app' },
  littleagain: { name: 'littleagain', brand: 'Little Again', origin: 'https://little-again-swap.vercel.app' },
}
export const child = (p) =>
  p.cat === 'Baby & kids' && p.mode !== 'Cash only' && p.method !== 'Remote' && !p.hidden
let active
export function disconnect() {
  disconnectFamily()
  active = null
}
export function bind(engine, network, partner) {
  const url = partner.origin + '/' + partner.name
  if (active !== partner || network.getLink(partner.name) !== url || network.name === partner.name)
    throw Error('Please reconnect to the published partner.')
  engine.onConsent = async (info) =>
    active === partner && info.kind === 'network' && info.peerOrigin === partner.origin ? 'allow' : 'decline'
  return url
}
export function verifyPeer(session, partner) {
  const n = session.network,
    c = n.config.exchange
  if (
    active !== partner ||
    session.base !== partner.origin ||
    n.name !== partner.name ||
    !n.getAgentSpec(n.findFrontMan()).tools?.includes('scout') ||
    !n.getAgentSpec('scout') ||
    c?.protocol !== 'family-swap/1' ||
    c.catalog !== '/api/family' ||
    c.category !== 'Baby & kids' ||
    c.rounds !== 2 ||
    c.approval !== 'both' ||
    c.directOnly !== true
  )
    throw Error('Partner does not offer compatible two-owner swaps.')
  return c
}
export async function discover(engine, network, partner, publicOnly = false) {
  permitFamily(partner.origin, partner.name)
  active = partner
  try {
    const url = bind(engine, network, partner)
    const peer = await engine.resolveRemote(
      url,
      [location.origin + '::' + network.name],
      undefined,
      engine.top.manifest,
    )
    const contract = verifyPeer(peer, partner)
    const response = await artifact(partner.origin + contract.catalog)
    if (!response.ok) throw Error('The partner catalog is unavailable.')
    const data = await response.json()
    if (
      data.site !== partner.name ||
      data.protocol !== contract.protocol ||
      !Array.isArray(data.items) ||
      data.items.length > 5000
    )
      throw Error('Invalid inventory.')
    // The public inventory determines what can be offered. Use authenticated records for availability and terms.
    const fields =
      'id title value method area condition kind size brand want desc cat style voice allowCash hours mode demo photos'.split(
        ' ',
      )
    const signature = (p) => JSON.stringify(fields.map((k) => p[k]))
    const available = new Set(data.items.filter(child).map(signature))
    const { market } = await request({ action: 'browse', site: partner.name, publicOnly })
    if (active !== partner) throw Error('Disconnected.')
    return market.filter((p) => child(p) && available.has(signature(p)))
  } catch (e) {
    disconnect()
    throw e
  }
}
