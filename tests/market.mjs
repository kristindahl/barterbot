// Embedded mock services only. No network writes.
import { stripTypeScriptTypes } from 'node:module'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

import {
  places,
  windows,
  categories,
  service,
  miles,
  styles,
  localGap,
  hasContact,
  pricePoints,
} from '../public/matching.js'
const root = fileURLToPath(new URL('../public', import.meta.url))
const code = stripTypeScriptTypes(
  fs.readFileSync(root + '/../backend/index.ts', 'utf8').replace(/^import \{[^}]*\} from .*$/gm, ''),
)
const id = 'af53e084-d73b-450b-bdf1-102e92f27a3f',
  site = 'http://127.0.0.1:4311'
const account = {
  id,
  email: 'private@example.test',
  identities: [
    {
      provider: 'google',
      identity_data: { name: 'Renée Lin', picture: 'https://lh3.googleusercontent.com/example' },
    },
  ],
}
const others = [{ id: crypto.randomUUID(), handle: 'renee_lin', revision: 1, profile: { mine: [] } }]
let user,
  handler,
  uploads = 0
const init = () => {
  user = undefined
}
const db = {
  auth: { getUser: () => ({ data: { user: account } }) },
  storage: {
    from: () => ({
      upload: () => {
        uploads++
        return {}
      },
      getPublicUrl: (key) => ({ data: { publicUrl: site + '/storage/v1/object/public/market/' + key } }),
    }),
  },
  rpc(k, args) {
    if (k === 'bb_reputation') return { data: {} }
    if (k === 'bb_limit') return { data: true }
    if (k === 'bb_commit') {
      if (args.proposed) return { data: { id: crypto.randomUUID() }, error: null }
      user.profile = args.changes
      return { data: { revision: ++user.revision } }
    }
    throw Error(k)
  },
  from(table) {
    if (table === 'bb_watch_hits')
      return {
        select() {
          return this
        },
        eq() {
          return this
        },
        order() {
          return this
        },
        limit() {
          return { data: [] }
        },
      }
    if (table === 'bb_rooms')
      return {
        select() {
          return this
        },
        in() {
          return { data: [] }
        },
      }
    let changes
    return {
      upsert(row) {
        user ??= { ...row, revision: 1 }
        return {}
      },
      in(k, values) {
        this.data = this.data.filter((row) => values.includes(row[k]))
        return this
      },
      select(fields) {
        this.data = [user, ...others]
        if (fields === 'id,profile->blocked')
          this.data = this.data.map((m) => ({ id: m.id, blocked: m.profile.blocked }))
        return this
      },
      eq(k, x) {
        this.data = [user]
        return this
      },
      update(delta) {
        changes = delta
        return this
      },
      maybeSingle() {
        if (others.some((u) => u.handle === changes.handle)) return { error: { code: '23505' } }
        Object.assign(user, changes)
        return { data: { revision: user.revision } }
      },
    }
  },
}
const sample = fs.readFileSync(root + '/photos/16.jpg')
const mockFetch = async (u) => new Response(sample, { headers: { 'Content-Type': 'image/jpeg' } })
const Deno = { env: { get: () => site }, serve: (fn) => (handler = fn) }
new Function(
  'Deno',
  'createClient',
  'places',
  'windows',
  'categories',
  'service',
  'miles',
  'styles',
  'localGap',
  'hasContact',
  'pricePoints',
  'fetch',
  code,
)(
  Deno,
  () => db,
  places,
  windows,
  categories,
  service,
  miles,
  styles,
  localGap,
  hasContact,
  pricePoints,
  mockFetch,
)
const call = async (action, fields = {}, status = 200, auth = true) => {
  const response = await handler(
    new Request(site, {
      method: 'POST',
      headers: auth ? { authorization: 'Bearer test' } : {},
      body: JSON.stringify({ action, ...fields }),
    }),
  )
  const result = await response.json()
  assert.equal(response.status, status, action + ': ' + result.error)
  return result
}
await call('social')
const draft = (await call('browse')).account.identity.draft
assert.deepEqual(draft, { name: 'Renée Lin', handle: 'renee_lin_2', photo: true })
assert.match((await call('portrait')).photo, /^data:image\/jpeg;base64,/)
await call('portrait', {}, 401, false)
await call('create', {}, 409)
assert.equal((await call('browse', {}, 200, false)).account, undefined)
assert.equal(uploads, 0)
await call('profile', { name: 'Test', handle: 'renee_lin', revision: 1 }, 409)
await call('profile', { name: 'Test', handle: 'test_user', revision: 0 }, 409)
await call(
  'profile',
  { name: 'Test', handle: 'test_user', avatar: 'https://example.com/photo.jpg', revision: 1 },
  400,
)
await call('profile', { name: 'Test', handle: 'test_user', revision: 1 })
await call('social')
assert.equal((await call('browse')).account.identity.draft, undefined)
assert.equal(user.profile.name, 'Test')
await call('profile', { name: 'R. L.', handle: 'Renny', revision: 2, bio: 'New bio', portfolio: [], url: '' })
assert.equal(user.handle, 'renny')
await call('save', { profile: { ...user.profile, name: 'Overwritten', reviewed: false }, revision: 3 })
assert.equal(user.profile.name, 'R. L.')
assert.equal(user.profile.reviewed, true)
user.profile.mine = [{ id: crypto.randomUUID(), title: 'Desk' }]
const result = await call('browse', {}, 200, false)
assert.equal(result.market[0].name, 'R. L.')
assert.doesNotMatch(JSON.stringify(result), /private@|googleusercontent|Renée|identity/)
init()
const info = account.identities[0]
info.provider = 'facebook'
info.identity_data = { name: 'Test User' }
await call('social')
assert.deepEqual((await call('browse')).account.identity.draft, {
  name: 'Test User',
  handle: 'test_user',
  photo: false,
})
user.profile.name = 'Customized'
assert.equal((await call('browse')).account.identity.draft, undefined)
info.identity_data = { name: 'private@example.test', picture: 'https://example.test/untrusted' }
user.profile.name = user.handle
assert.equal((await call('browse')).account.identity.draft.name, '')
await call('portrait', {}, 400)
info.provider = 'google'
info.identity_data = { name: 'Renée Lin', picture: 'https://lh3.googleusercontent.com/example' }
init()
await call('social')
console.log(
  'Passed private draft, Google, Facebook, photo source, collision, revision, email privacy and returning-member tests',
)
const profile = user.profile
Object.assign(profile, { name: 'Casey', reviewed: true })
const itemId = crypto.randomUUID()
const item = (owner, title, value, want) => ({
  id: crypto.randomUUID(),
  title,
  cat: 'Furniture',
  method: 'Meet nearby',
  value,
  floor: value - 5,
  photos: [site + '/storage/v1/object/public/market/' + owner + '/' + crypto.randomUUID() + '.jpg'],
  want,
  desc: 'In good shape',
  mode: 'Trade only',
  owner: 0,
  hidden: false,
})
const mine = item(id, 'Standing desk', 380, 'Espresso machine')
const peer = item(others[0].id, 'Espresso machine', 350, 'Standing desk')
const agent = {
  name: 'Scout',
  style: 'Firm',
  cash: true,
  cap: 40,
  watch: true,
  wishlist: ['espresso', 'stroller'],
}
await call('save', { profile: { ...profile, mine: [mine], agent }, revision: 1 })
assert.deepEqual(user.profile.agent, agent)
Object.assign(others[0].profile, { ...profile, name: 'Jo', mine: [peer], agent: { ...agent, cap: 30 } })
const terms = (p, m) =>
  JSON.stringify([
    p.title,
    p.value,
    p.desc,
    p.method,
    p.want,
    p.photos,
    m.profile.area,
    p.condition,
    p.size,
    p.specialty,
    p.turnaround,
    p.revisions,
    p.experience,
    p.brand,
    p.kind,
    p.url,
  ])
const offer = {
  ids: [mine.id, peer.id],
  window: 'Saturday morning',
  terms: [terms(user.profile.mine[0], user), terms(peer, others[0])],
}
await call('create', offer, 409)
await call('create', { ...offer, adjustment: 30 }, 409)
await call('create', { ...offer, adjustment: -25 }, 409)
await call('checkTrade', offer, 409)
await call('checkTrade', { ...offer, adjustment: -30 })
await call('create', { ...offer, adjustment: -30 })
others[0].profile.agent.cap = 29
await call('create', { ...offer, adjustment: -30 }, 409)
others[0].profile.agent.cash = false
await call('create', { ...offer, adjustment: -30 }, 409)
others[0].profile.agent.cash = true
others[0].profile.agent.cap = 30
const publicFields = (await call('browse', {}, 200, false)).market[0]
assert.equal(publicFields.style, 'Firm')
assert.doesNotMatch(JSON.stringify(publicFields), /stroller|Scout|floor|cap"/)
console.log('Passed private agent settings, cash difference, hidden floor, opt-in and cap checks')

// Two synthetic participants and a private room. No messages leave this process.
assert.ok(miles('98101', 'Seattle, WA') < 3)
assert.ok(miles('00601', 'Miami, FL') > 500)
assert.ok(miles('90210', 'Los Angeles, CA') < 20)
assert.ok(miles('02108', 'Boston, MA') < 10)
assert.ok(miles('10001', 'New York, NY') < 10)
const roomId = crypto.randomUUID(),
  partner = others[0].id
const testRoom = {
  id: roomId,
  participants: [partner, id],
  room: {
    status: 'Awaiting approval',
    window: 'Saturday morning',
    time: Date.now(),
    version: 1,
    lastActor: 0,
    event: 'created',
    approved: [0],
    received: [],
    messages: [],
    names: ['Owner A', 'Owner B'],
    ids: [peer.id, mine.id],
    items: [peer, mine],
  },
}
const dbRpc = db.rpc,
  dbFrom = db.from
const reviews = [],
  reports = []
let seen = 0
db.rpc = (name, args) => {
  if (name === 'bb_mark_read') {
    assert.equal(args.who, id)
    seen = args.seen
    return {}
  }
  if (name === 'bb_expire') {
    testRoom.room.status = 'Expired'
    return {}
  }
  return dbRpc(name, args)
}
db.from = (table) => {
  if (table === 'bb_history')
    return {
      select() {
        return this
      },
      eq() {
        return this
      },
      data: [],
    }
  if (table === 'bb_reads')
    return {
      select() {
        return this
      },
      eq() {
        return { data: [{ conversation: roomId, version: seen }] }
      },
    }
  if (table === 'bb_reports')
    return {
      insert(row) {
        reports.push(row)
        return {}
      },
    }
  if (table === 'bb_reviews')
    return {
      insert(row) {
        if (reviews.length) return { error: { code: '23505' } }
        reviews.push(row)
        return {}
      },
      select() {
        return this
      },
      eq() {
        return this
      },
      order() {
        return this
      },
      limit() {
        return { data: reviews }
      },
      data: reviews,
    }
  if (table === 'bb_rooms')
    return {
      contains(k, ids) {
        assert.deepEqual(ids, [id])
        return this
      },
      eq(k, x) {
        if (k === 'id') this.ok = x === roomId
        return this
      },
      maybeSingle() {
        return { data: this.ok ? structuredClone(testRoom) : null }
      },
      order() {
        return this
      },
      limit() {
        return { data: [{ ...testRoom, ...testRoom.room }] }
      },
      update(values) {
        this.patch = values
        return this
      },
      select() {
        if (!this.patch) return this
        Object.assign(testRoom, this.patch)
        return { data: [{ id: roomId }] }
      },
    }
  return dbFrom(table)
}
const roomFields = { token: roomId, subject: 0 }
assert.equal((await call('activity'))[0].kind, 'New offer')
await call('read', { token: crypto.randomUUID() }, 403)
assert.equal((await call('read', roomFields)).room.expires, testRoom.room.time + 172800000)
assert.deepEqual(await call('activity'), [])
await call('review', { ...roomFields, stars: 4, comment: 'Good' }, 403)
await call('approve', { ...roomFields, version: 1 })
assert.equal(testRoom.room.status, 'Reserved')
await call('message', { ...roomFields, version: 2, text: 'Ready' })
assert.deepEqual(await call('activity'), [])
Object.assign(testRoom.room, { version: 4, lastActor: 0 })
assert.equal((await call('activity'))[0].kind, 'New message')
await call('reportRoom', { ...roomFields, reason: 'Safety', details: 'Sample report' })
assert.equal(reports[0].subject, partner)
assert.equal(JSON.stringify(testRoom).includes('Sample report'), false)
await call('receive', { ...roomFields, version: 4 })
assert.equal(testRoom.room.status, 'Reserved')
testRoom.completed_at = new Date().toISOString()
Object.assign(testRoom.room, { received: [1, 0], status: 'Completed', version: 6 })
await call('review', { ...roomFields, stars: 6, comment: 'Good' }, 400)
await call('review', { ...roomFields, subject: 1, stars: 5, comment: 'Good' }, 400)
await call('review', { ...roomFields, stars: 5, tags: ['Unrecognized'] }, 400)
await call('review', { ...roomFields, stars: 5, tags: ['On time', 'On time'] }, 400)
await call('review', { ...roomFields, stars: 5, tags: ['On time'] })
assert.deepEqual(reviews[0].tags, ['On time'])
assert.equal(reviews[0].comment, '')
await call('review', { ...roomFields, stars: 5, comment: 'Again' }, 409)
assert.equal(reviews.length, 1)
assert.deepEqual((await call('read', roomFields)).room.reviewed, [0])
Object.assign(testRoom.room, { status: 'Awaiting approval', time: Date.now() - 172801000, approved: [0] })
await call('approve', { ...roomFields, version: 6 }, 409)
assert.equal(testRoom.room.status, 'Expired')
console.log(
  'Passed ZIP and city lookup, room privacy, offer and message notifications, read state, expiration, reports and completed-trade review checks.',
)
