import './social.js'
import { request, token } from './exchange.js'
const guest = {
  name: 'Guest',
  area: 'Seattle, WA',
  radius: 25,
  wishes: [],
  mine: [],
  services: true,
  loops: true,
}
let boot,
  offline = false
try {
  boot = await request({ action: 'browse' })
} catch (err) {
  if (!token())
    try {
      boot = await request({ action: 'browse' })
    } catch {}
  if (!boot) offline = true
}
const account = boot?.account
export const signed = !!account
export let handle = account?.handle
export const identity = account?.identity
export const user = { ...(account?.profile || guest), trades: [], threads: [], sessions: [], offline }
export const hits = boot?.hits || []
export const market = boot?.market || []
export const samples = !market.length && !user.mine.length && !offline
if (samples) market.push(...(await examples()).map((p) => ({ ...p, sample: true })))
let revision = account?.revision,
  queue = Promise.resolve()
let saved = JSON.stringify(account?.profile)
export async function store(u) {
  if (!signed) return
  const { trades, threads, sessions, offline, ...p } = u
  const json = JSON.stringify(p)
  queue = queue
    .catch(() => {})
    .then(async () => {
      if (json === saved) return
      const next = await request({ action: 'save', profile: JSON.parse(json), revision })
      revision = next.revision
      saved = json
    })
  return queue
}
// Serialize profile edits with listing changes so they share one revision.
export function updateProfile(details) {
  queue = queue
    .catch(() => {})
    .then(async () => {
      const next = await request({ action: 'profile', ...details, revision })
      revision = next.revision
      handle = next.handle
      if (identity) delete identity.draft
      Object.assign(user, next.fields)
      saved = JSON.stringify({ ...JSON.parse(saved), ...next.fields })
    })
  return queue
}
export async function uploadPhotos(files) {
  return Promise.all(
    files.map(async (src) =>
      src.startsWith('data:') ? (await request({ action: 'upload', photo: src.split(',')[1] })).url : src,
    ),
  )
}
async function examples() {
  const doc = await (await fetch('members/agent-manifest.json')).json()
  const lists = await Promise.all(
    doc.networks.map(async (n) => (await (await fetch('members/' + n.hocon)).json()).market.items),
  )
  return lists.flat().sort((a, b) => a.rank - b.rank)
}
export {photo} from './photo.js'
