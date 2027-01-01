import { SQL, run, api, save, register, local, sessions, list, read } from './database.mjs'
import worker from '../../api/away.mjs'
import { sites } from '../../public/partner.js'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { recap } from '../../public/review.js'
import { createHash } from 'node:crypto'
const sha = (s) => createHash('sha256').update(s).digest('hex')
// Run with node tests/e2e/requirements.mjs. No external calls or real accounts.
const fixtures = {}
const scenarios = [
  ['shirt', 'size', 'BB', 'Shirt size M', 'Shirt', { size: 'Medium' }, 'verified'],
  ['shoe', 'size', 'BB', 'Running shoes size 9', 'Running shoes', { size: '8' }, 'conflict'],
  ['coat', 'size', 'LA', 'Winter coat size 4T', 'Winter coat size 2T', { size: '2T' }, 'conflict'],
  ['unknownSize', 'size', 'LB', 'Rain boots size 5', 'Rain boots', { size: 'Toddler' }, 'unconfirmed'],
  [
    'desk',
    'dimensions',
    'BB',
    'Desk up to 48 inches wide',
    'Desk',
    { desc: 'Width: 4 ft. Solid oak.' },
    'verified',
  ],
  [
    'shelf',
    'dimensions',
    'BB',
    'Shelf under 90 cm wide',
    'Shelf',
    { desc: '90 cm wide, 20 cm deep.' },
    'conflict',
  ],
  [
    'bins',
    'dimensions',
    'LA',
    'Toy bins 30 x 20 cm',
    'Toy bins',
    { desc: 'Dimensions 300 x 200 mm.' },
    'verified',
  ],
  [
    'unknownWidth',
    'dimensions',
    'LB',
    'Toy box up to 36 inches wide',
    'Toy box',
    { desc: '24 inches high.' },
    'unconfirmed',
  ],
  ['phone', 'compatibility', 'BB', 'Case for iPhone 15 Pro', 'Case for iPhone 15', {}, 'conflict'],
  [
    'port',
    'compatibility',
    'BB',
    'USB-C charger',
    'Charger',
    { desc: 'Includes a USB Type-C connector.' },
    'verified',
  ],
  [
    'monitor',
    'compatibility',
    'LA',
    'Baby monitor charger for USB-C',
    'Baby monitor charger',
    { desc: 'Micro USB only.' },
    'conflict',
  ],
  ['unknownDevice', 'compatibility', 'LB', 'Tablet case for iPad Air 5', 'Tablet case', {}, 'unconfirmed'],
  ['chair', 'condition', 'BB', 'Chair in good condition', 'Chair', { condition: 'Excellent' }, 'verified'],
  ['lamp', 'condition', 'BB', 'Lamp in excellent condition', 'Lamp', { condition: 'Fair' }, 'conflict'],
  ['train', 'condition', 'LA', 'Train set like new', 'Train set', { condition: 'Like new' }, 'verified'],
  [
    'unknownCondition',
    'condition',
    'LB',
    'Story books in good condition',
    'Story books',
    { condition: '' },
    'unconfirmed',
  ],
  ['books', 'age range', 'BL', 'Books for ages 3-5', 'Books', { size: '2–6 years' }, 'verified'],
  ['puzzle', 'age range', 'BL', 'Puzzle for age 2', 'Puzzle', { size: '3+ years' }, 'conflict'],
  [
    'months',
    'age range',
    'LA',
    'Activity toy for 18 months',
    'Activity toy',
    { size: '1–2 years' },
    'verified',
  ],
  ['unknownAge', 'age range', 'LA', 'Board game for ages 5–7', 'Board game', { size: 'Kids' }, 'unconfirmed'],
]

for (const [test, field, where, want, title, extra, state] of scenarios)
  for (const voice of ['Friendly', 'Direct', 'Collaborative']) {
    await run('begin')
    const serial = Object.keys(fixtures).length
    const timing = false,
      cross = ['LB', 'BL'].includes(where),
      little = where === 'LA',
      cash = false
    const a = await register('voice_a' + serial, 'Ballard', true),
      b = await register('voice_b' + serial, 'Ballard', true)
    const kid = { cat: 'Baby & kids', kind: 'Toys', size: 'Kids', value: 20, floor: 18 }
    const props = [
      {
        ...kid,
        ...(where === 'BB' ? { cat: 'Home', kind: '', size: '' } : {}),
        ...(where[0] === 'L' ? { site: 'littleagain' } : {}),
        title,
        want: 'Building blocks',
        ...extra,
      },
      {
        ...kid,
        ...(little || where === 'BL' ? { site: 'littleagain' } : {}),
        title: 'Building blocks',
        want,
      },
    ]
    props[0].kind =
      where === 'BB'
        ? ''
        : ['coat', 'unknownSize'].includes(test)
          ? 'Clothes'
          : ['unknownCondition', 'books'].includes(test)
            ? 'Books'
            : ['bins', 'unknownWidth', 'unknownDevice', 'monitor'].includes(test)
              ? 'Gear'
              : 'Toys'
    if (['shirt', 'desk', 'phone', 'train', 'monitor', 'months', 'lamp', 'unknownSize'].includes(test))
      props.reverse()
    const first = await list(a, props[0], test === 'barter' ? 16 : 100)
    const second = await list(b, props[1], test === 'barter' ? 0 : 102)
    for (const u of [a, b]) {
      await save(u, (p) => {
        p.agent = {
          name: 'Pip',
          style: 'Balanced',
          voice,
          away: true,
          awayBarter: !little && !cross,
          awayPartner: cross,
          awayLittle: little,
          awayCash: cash,
          cash,
          cap: cash ? 10 : 0,
          wishlist: [],
        }
        if (u === a) p.wishes = [second.id]
        p.hours = timing ? (u === a ? 'Flexible' : 'Sunday afternoon') : 'Saturday morning'
      })
      await u.call('logout')
    }
    assert.equal(sessions.size, 0)

    for (const u of [a, b]) {
      await api(u.token, 'inbox', {}, 401)
      await api(null, 'refresh', { refresh: u.refresh }, 401)
    }
    const snapshot = await run('select id,handle,profile,revision from bb_members')
    assert.equal(snapshot.length, 2)
    fixtures[test + '-' + voice] = { test, voice, timing, little, cross, a, b, second, snapshot }
    await run('rollback')
  }
assert.equal(sessions.size, 0)
const testOne = async ({ test, voice, timing, little, cross, a, b, second, snapshot }, sample) => {
  assert.equal(sessions.size, 0)
  await run('begin')
  // Restrict each in-memory snapshot to the same two logged-out participants.
  for (const owner of snapshot) {
    await run('insert into auth.users (id) values ($1)', [owner.id])
    await run('insert into bb_members(id,handle,profile,revision) values ($1,$2,$3,$4)', [
      owner.id,
      owner.handle,
      JSON.stringify(owner.profile),
      owner.revision,
    ])
  }
  const routes = [],
    raw = [],
    catalogs = []
  const handlers = {}
  for (const name of Object.keys(sites)) {
    const src = read('../../api/family.mjs').replace(
      "const site = 'barterbot'",
      "const site = '" + name + "'",
    )
    handlers[name] = (
      await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))
    ).default
  }
  let error
  globalThis.fetch = async (url, opts = {}) => {
    try {
      assert.equal(sessions.size, 0)
      if (url.endsWith('/functions/v1/market'))
        return local(JSON.parse(opts.body), opts.headers.authorization?.slice(7))
      // Check the exact request before replaying the recorded AI response.
      if (url.endsWith('/credits')) return Response.json({ balance: 0.027 })
      if (url.endsWith('/chat/completions')) {
        const { model, messages, response_format, max_tokens } = JSON.parse(opts.body)
        assert.equal(model, 'openai/gpt-4.1-nano')
        assert.doesNotMatch(opts.body, /Friendly|Direct voice|Collaborative|chatReply/)
        assert.doesNotMatch(opts.body, /voice_a|voice_b|private|wishlist|floor|memory|awayCash|\bcap\b/)
        assert(raw.length < 3)
        const n = raw.length

        const call = sample.calls[n]
        assert(call)

        assert.equal(
          sha(JSON.stringify({ messages, response_format })),
          call.digest,
          test + ' ' + voice + ' ' + n,
        )
        const { response, usage } = call
        assert(response && usage)
        raw.push({ response, usage })
        return Response.json({ choices: [{ message: { content: JSON.stringify(response) } }], usage })
      }
      const u = new URL(url),
        site = Object.keys(sites).find((k) => sites[k].origin === u.origin)
      assert(site && opts.credentials === 'omit' && opts.redirect === 'error' && !opts.headers?.authorization)
      if (u.pathname !== '/api/family')
        return Response.json(
          JSON.parse(read((site === 'barterbot' ? '../../public' : '../../little') + u.pathname)),
        )
      const body = opts.body && JSON.parse(opts.body)
      if (body) {
        assert.deepEqual(Object.keys(body).sort(), ['id', 'protocol', 'receive', 'slot', 'value'])
        routes.push(site)
      } else catalogs.push(site)
      let code, data
      await handlers[site](
        { method: opts.method, body },
        {
          setHeader() {},
          status(n) {
            code = n
            return this
          },
          end() {},
          json(result) {
            data = result
          },
        },
      )
      return Response.json(data ?? {}, { status: code })
    } catch (e) {
      error = e
      throw e
    }
  }
  const tick = async () => {
    let code, data
    await worker(
      {
        method: 'GET',
        headers: { authorization: 'Bearer ' + process.env.CRON_SECRET, 'x-vercel-oidc-token': 'fixture' },
      },
      {
        setHeader() {},
        status(n) {
          code = n
          return this
        },
        end() {},
        json(v) {
          data = v
        },
      },
    )
    if (error) throw error
    return { code, ...data }
  }
  const before = sessions.size,
    t = await tick()
  assert.equal(t.saved, 1, JSON.stringify(t))
  assert.equal(sessions.size, 0)
  const [entry] = (await run('select entry from bb_history')).map((r) => r.entry)
  assert(entry.away && !entry.room)
  assert.equal((await run('select * from bb_rooms')).length, 0)
  if (cross && raw.length > 1) assert(routes.includes('littleagain') && routes.includes('barterbot'))
  const secondTick = await tick()
  assert.equal(secondTick.state, 'idle')
  const verified = {
    test,
    voice,
    t,
    before,
    after: sessions.size,
    rooms: 0,
    secondTick,
    sites: catalogs,
    routes,
    names: entry.snapshot.map((p) => p.title),
    status: entry.status,
    window: entry.window,
    adjustment: entry.adjustment,
    log: entry.log.map(({ text, decision, terms, source }) => ({ text, decision, terms, source })),
    raw,
  }

  assert.equal(raw.length, sample.calls.length)
  assert.equal(raw.length, verified.log.length)
  {
    const tokens = new Map()
    for (const user of [a, b])
      tokens.set(
        user.handle,
        (await api(null, 'login', { handle: user.handle, password: user.password })).token,
      )
    const call = async (user, action) => api(tokens.get(user.handle), action)
    const owner = (await call(a, 'history')).sessions
    assert.equal(owner.length, 1)
    assert.equal((await call(b, 'history')).sessions.length, 0)
    for (const littleSite of [true, false]) {
      const html = recap(owner, (await call(a, 'browse')).account.profile, littleSite)
      assert(html.includes('While you were away') && html.includes(second.title))
      if (entry.agreed) assert(html.includes('Review offer'))
      else assert(!html.includes('Review offer'))
    }
    verified.privateHistory = true
    verified.bothRecaps = true

    for (const token of tokens.values()) await api(token, 'logout')
    assert.equal(sessions.size, 0)
  }
  await run('rollback')
  return verified
}
const records = JSON.parse(readFileSync(new URL('./requirements.json', import.meta.url), 'utf8'))
const counts = new Map()
let calls = 0
for (const record of records) {
  const { scope, voice } = record
  const key = scope + '-' + voice
  const result = await testOne(fixtures[key], record)
  counts.set(key, (counts.get(key) || 0) + 1)
  const pass = scenarios.find((x) => x[0] === scope)[6] !== 'verified'
  assert.equal(result.status, pass ? 'No match' : 'Review', key)
  assert.equal(record.calls.at(-1).response.action, pass ? 'decline' : 'recommend')
  if (!pass) assert.equal(result.adjustment, 0)
  else assert.match(result.log.at(-1).text, /pass|looking/)
  calls += record.calls.length
}
assert.equal(counts.size, 60)
for (const n of counts.values()) assert.equal(n, 2)
assert.equal(calls, 216)
assert.equal(sessions.size, 0)
await SQL.close()
console.log('Passed 120 signed-out replays across five listing requirements and three voices.')
