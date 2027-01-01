import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { SQL, run, api, register, save, list, local, read, sessions, images } from './database.mjs'
import { catalog } from './catalog.mjs'
import { login, checkTrade, create } from '../../public/exchange.js'
import worker from '../../api/away.mjs'
import { openBrowser, visitor, healthy } from './browser.mjs'
import { readFileSync } from 'node:fs'
after(() => SQL.close())
let session,
  turns = 0
globalThis.sessionStorage = { setItem: (_, value) => (session = value), getItem: () => session }
globalThis.fetch = async (url, opts) => {
  if (url.endsWith('/functions/v1/market'))
    return local(
      JSON.parse(opts.body),
      (opts.headers.authorization || opts.headers.Authorization || '').slice(7),
    )
  if (url === 'https://ai-gateway.vercel.sh/v1/credits') return Response.json({ balance: 1 })
  if (url === 'https://ai-gateway.vercel.sh/v1/chat/completions') {
    assert.equal(sessions.size, 0)
    assert.doesNotMatch(opts.body, /demo_|floor|wishlist|reputation|preferRated/)
    turns++
    const data = JSON.parse(JSON.parse(opts.body).messages[1].content)
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              action: ['offer', 'counter', 'recommend'][data.turns.length],
              slot: data.possibleTimes[0],
              chatReply: [
                'The espresso machine fits my request. Would you trade it for a standing desk?',
                'The desk works for me, but Saturday is out. How about Sunday?',
                'Sunday works for the espresso machine.',
              ][data.turns.length],
              fit: 'requested',
            }),
          },
        },
      ],
      usage: { prompt_tokens: 240, completion_tokens: 35 },
    })
  }
  throw Error('External calls disabled')
}
const tick = async () => {
  let status, output
  const res = {
    setHeader() {},
    status(s) {
      status = s
      return this
    },
    json(o) {
      output = o
    },
    end() {},
  }
  await worker(
    {
      method: 'GET',
      headers: { authorization: 'Bearer ' + process.env.CRON_SECRET, 'x-vercel-oidc-token': 'fixture' },
    },
    res,
  )
  assert.equal(status, 200)
  return output
}
const agent = { name: 'Test', style: 'Balanced', wishlist: [], preferRated: true }
const view = async (u, token) => (await u.call('read', { token })).room
const act = async (u, token, action, fields = {}) => {
  const { version } = await view(u, token)
  return (await u.call(action, { token, version, ...fields })).room
}
const remove = (u) => u.call('deleteAccount', { handle: u.handle, current: u.password, confirm: 'DELETE' })
test('Offline worker, session revocation, private draft, duplicate prevention, settlement and return', async () => {
  const a = await register('first'),
    b = await register('second')
  for (const u of [a, b]) await save(u, (p) => (p.agent = { ...agent, away: true }))
  await list(a)
  const coffee = await list(b, { title: 'Espresso machine', want: 'Standing desk' }, 0)
  await save(a, (p) => (p.wishes = [coffee.id]))
  await save(b, (p) => (p.hours = 'Sunday afternoon'))
  for (const u of [a, b]) {
    await u.call('logout')
    await api(null, 'refresh', { refresh: u.refresh }, 401)
    await u.call('inbox', {}, 401)
  }
  assert.equal(sessions.size, 0)
  assert.equal((await tick()).saved, 1)
  assert.equal((await tick()).state, 'idle')
  assert.equal(turns, 3)
  assert.equal(sessions.size, 0)
  const spend = await run('select settled,background,nano::int from bb_spend')
  assert.equal(spend.length, 1)
  assert(spend[0].settled && spend[0].background && spend[0].nano > 0)
  let notices = 0
  for (const { handle, password } of [a, b]) {
    const { token } = await api(null, 'login', { handle, password })
    const alerts = await api(token, 'activity')
    assert.equal((await api(token, 'inbox')).length, 0)
    if (alerts.length) {
      notices++
      assert.equal(alerts[0].kind, 'Agent proposal')
      const [draft] = (await api(token, 'history')).sessions
      assert(draft.agreed && draft.away && draft.status === 'Review')
      const browser = await openBrowser()
      try {
        const c = await visitor(browser, 390)
        await c.login({ handle, password })
        await c.go('/#agent')
        await c
          .loc('.agent-status')
          .getByText(/While you were away/)
          .waitFor()
        assert((await c.loc('.agent-status').innerText()).includes(draft.snapshot.at(-1).title))
        assert.equal(await c.loc('[data-do="example"]').count(), 0)
        assert.equal(await c.loc('[data-do^="start:"]').count(), 0)
        assert(
          (await c.loc('.agent-status').boundingBox()).y <
            (await c.loc('.agent-layout aside').boundingBox()).y,
        )
        assert(await c.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
        if (process.env.BB_SNAPSHOTS)
          await c.page.screenshot({ path: process.env.BB_SNAPSHOTS + '/agent-review.png', fullPage: true })
        const seen = c.page.waitForResponse(
          (r) => r.request().postData()?.includes('"seen"') && r.status() === 200,
        )
        await c.click('session:' + draft.key)
        await seen
        assert.equal(await c.loc('.turn').count(), 3)
        await c.page.getByText('Saturday morning → Sunday afternoon').waitFor()
        assert.equal(draft.window, 'Sunday afternoon')
        if (process.env.BB_SNAPSHOTS)
          await c.page.screenshot({ path: process.env.BB_SNAPSHOTS + '/revised-trade.png' })
        await c.loc('[data-do^="accept:"]').waitFor()
        assert.equal((await api(token, 'inbox')).length, 0)
        await c.click('close')
        await c.logout()
        healthy()
      } finally {
        await browser.close()
      }
      assert.deepEqual(await api(token, 'activity'), [])
    }
    await api(token, 'logout')
  }
  assert.equal(notices, 1)
})
test('Visibility gate, reciprocal reviews, three-person privacy and exact day 14 cutoff', () =>
  SQL.exec(read('../reputation.sql')))
test('Fictional catalog, real watch separation, 3-way approvals, private reports and deletion cleanup', async () => {
  const outside = await register('outsider')
  await save(outside, (p) => {
    p.demo = true
    p.agent = { ...agent, watch: true, wishlist: ['desk', 'bike', 'camera'] }
  })
  assert.equal((await outside.call('browse')).account.profile.demo, undefined)
  const accounts = []
  for (const [index, u] of catalog.entries()) {
    const member = await register('demo_' + index, u.area, true)
    accounts.push(member)
    const items = []
    for (const item of u.items) {
      const photo = readFileSync(
        new URL('../../public/photos/' + item.photos[0] + '.jpg', import.meta.url),
      ).toString('base64')
      const { url } = await member.call('upload', { photo })
      items.push({ ...item, id: crypto.randomUUID(), photos: [url] })
    }
    await save(member, (p) => {
      p.mine = items
      p.demo = false
      p.agent = { ...agent, watch: true, wishlist: ['bike'] }
    })
    assert((await member.call('browse')).account.profile.demo)
  }
  const [a, b, c, d] = accounts
  const guest = (await api(null, 'browse')).market.filter((p) => p.demo)
  assert.equal(guest.length, 20)
  assert(guest.every((p) => p.sample && !('floor' in p)))
  assert.equal(new Set(guest.map((p) => p.cat)).size, 9)
  assert.equal((await outside.call('browse')).hits.length, 0)
  assert.equal((await a.call('browse')).hits.length, 1)
  const byOwner = (u) => guest.find((p) => p.owner === u.id)
  await outside.call('create', { ids: [byOwner(a).id] }, 403)
  const live = await list(outside, { title: 'Bike' })
  await a.call('create', { ids: [live.id] }, 403)
  assert.equal((await a.call('browse')).hits.length, 1)
  assert((await a.call('browse')).market.every((p) => p.demo && !p.sample))
  login({ token: a.token })
  const chain = [a, b, c].map(byOwner)
  await checkTrade(chain, 'Sunday afternoon')
  const token = await create(chain, [], 'Sunday afternoon')
  await d.call('read', { token }, 403)
  await b.call('review', { token, subject: 0, stars: 5 }, 403)
  await act(b, token, 'approve')
  await c.call('approve', { token, version: 1 }, 409)
  assert.equal((await act(c, token, 'approve')).status, 'Reserved')
  for (const u of [a, b, c]) await act(u, token, 'receive')
  assert.equal((await view(b, token)).status, 'Completed')
  await a.call('review', { token, subject: 1, stars: 5, tags: ['On time'] })
  await a.call('review', { token, subject: 1, stars: 4 }, 409)
  await a.call('review', { token, subject: 0, stars: 5 }, 400)
  assert.equal((await b.call('reputation', { owner: 'me' })).count, 0)
  await b.call('review', { token, subject: 0, stars: 4 })
  assert.equal((await b.call('reputation', { owner: 'me' })).count, 1)
  await b.call('reportRoom', { token, subject: 0, reason: 'Safety', details: 'Private fixture' })
  await api(null, 'support', { reason: 'Support', details: 'Test support' })
  await outside.call('reportListing', {
    owner: d.id,
    listing: byOwner(d).id,
    reason: 'Spam',
    details: 'Test listing',
  })
  assert.equal((await run('select id from bb_reports')).length, 3)
  assert(!JSON.stringify(await view(a, token)).includes('Private fixture'))
  const [{ snapshot }] = await run('select bb_snapshot() as snapshot')
  assert(snapshot.photos.length >= 20 && snapshot.tables.bb_reviews.length === 2)
  assert(!JSON.stringify(snapshot).includes(a.password))
  await remove(a)
  assert((await view(c, token)).closed)
  assert(![...images.keys()].some((k) => k.startsWith(a.id + '/')))
  assert.equal((await b.call('reputation', { owner: 'me' })).count, 0)
})
test('Cash adjustment opt-in, stale terms, offer collision, offer expiration and release', async () => {
  const a = await register('adjust_a'),
    b = await register('adjust_b')
  for (const u of [a, b]) await save(u, (p) => (p.agent = { ...agent, cash: true, cap: 30 }))
  const x = await list(a),
    y = await list(b, { title: 'Chair', value: 225 }, 3)
  const all = (await api(null, 'browse')).market
  const pair = [x, y].map((v) => all.find((p) => p.id === v.id))
  login({ token: a.token })
  await assert.rejects(checkTrade(pair, 'Sunday afternoon', 31), /Cash terms/)
  await assert.rejects(checkTrade([pair[0], { ...pair[1], value: 220 }], 'Sunday afternoon'), /Terms changed/)
  const token = await create(pair, [], 'Sunday afternoon', 25)
  await assert.rejects(create(pair, [], 'Sunday afternoon', 25), /pending/)
  await b.call('approve', { token, version: 1, adjustment: 20 }, 409)
  await run("update bb_rooms set room=jsonb_set(room,'{time}','1') where id=$1", [token])
  await run('select bb_expire()')
  assert.equal((await view(a, token)).status, 'Expired')
  assert((await b.call('browse')).market.some((p) => p.id === x.id))
})
test('Refresh rotation, concurrent edits, stale drafts, single-use recovery, invalid uploads', async () => {
  const a = await register('edits')
  const { token } = await api(null, 'refresh', { refresh: a.refresh })
  await api(null, 'refresh', { refresh: a.refresh }, 401)
  const call = (...args) => api(token, ...args)
  const {
    account: { profile, revision },
  } = await call('browse')
  await call('save', { profile, revision })
  await call('save', { profile, revision }, 409)
  const { version } = await call('saveDraft', { fields: { title: 'A' }, photos: [] })
  await call('saveDraft', { version, fields: { title: 'B' } })
  await call('saveDraft', { version, fields: { title: 'C' } }, 409)
  assert.equal((await call('draft')).draft.fields.title, 'B')
  await call('upload', { photo: 'YWJj' }, 400)
  const { code } = await call('recoveryCode', { current: a.password, handle: a.handle })
  const args = { handle: a.handle, password: crypto.randomUUID(), code }
  await api(null, 'recover', args)
  await api(null, 'recover', args, 400)
})
