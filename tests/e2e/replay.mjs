import { SQL, run, api, save, register, local, sessions, list, read } from './database.mjs'
import worker from '../../api/away.mjs'
import { sites } from '../../public/partner.js'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { recap } from '../../public/review.js'
import { createHash } from 'node:crypto'
const sha = (s) => createHash('sha256').update(s).digest('hex')
// Run with node tests/e2e/replay.mjs. No external calls or real accounts.
const fixtures = {}
for (const test of ['barter', 'cross', 'little', 'timing', 'reading', 'sub', 'size', 'reverse'])
  for (const voice of ['Friendly', 'Direct', 'Collaborative']) {
    await run('begin')
    const serial = Object.keys(fixtures).length
    const timing = test === 'timing',
      cross = test === 'cross' || timing || test === 'reverse',
      little = test === 'little' || test === 'size',
      cash = test === 'little' || test === 'reverse'
    const a = await register('voice_a' + serial, 'Ballard', true),
      b = await register('voice_b' + serial, 'Ballard', true)
    const kid = {
      cat: 'Baby & kids',
      kind: 'Clothes',
      title: 'Baby clothes',
      value: 20,
      floor: 18,
      want: cross ? 'Storytime book stack' : 'Alphabet blocks',
    }
    const props =
      test === 'barter'
        ? [
            { title: 'Standing desk', want: 'Espresso machine' },
            { title: 'Espresso machine', want: 'Standing desk', cat: 'Home' },
          ]
        : [
            { ...kid, ...(little ? { site: 'littleagain' } : {}) },
            {
              ...kid,
              site: 'littleagain',
              kind: cross ? 'Books' : 'Toys',
              title: cross ? 'Storytime book stack' : 'Alphabet blocks',
              want: cross ? 'Alphabet blocks' : 'Baby clothes',
              value: cross ? 20 : 25,
              floor: 19,
            },
          ]
    if (timing) {
      props[1].want = 'Baby clothes'
      props.reverse()
    }
    if (test === 'reading')
      props.splice(
        0,
        2,
        { ...kid, title: 'Wooden blocks', kind: 'Toys', want: 'Storytime books to read with my toddler' },
        { ...kid, title: 'Storytime book stack', kind: 'Books', want: 'Wooden blocks' },
      )
    if (test === 'sub')
      props.splice(
        0,
        2,
        { title: 'Office chair', want: 'Small desk for a laptop' },
        { title: 'Folding laptop table', want: 'Office chair' },
      )
    if (test === 'size')
      props.splice(
        0,
        2,
        { ...kid, site: 'littleagain', title: 'Winter coat size 2T', size: '2T', want: 'Rain boots' },
        { ...kid, site: 'littleagain', title: 'Rain boots', want: 'Winter coat size 4T' },
      )
    if (test === 'reverse')
      props.splice(
        0,
        2,
        {
          ...kid,
          site: 'littleagain',
          title: 'Building blocks',
          kind: 'Toys',
          want: 'Picture books',
          value: 28,
          floor: 24,
        },
        { ...kid, title: 'Picture books', kind: 'Books', want: 'Building blocks' },
      )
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

        // The December baseline predates the unified requirement hint. Verify
        // the current check first, then compare the rest to the archived input.
        const current = JSON.stringify({ messages, response_format })
        let archived = current
        if (test === 'size' && n === 1) {
          const hint =
            'Required size conflicts with the listing. Decline for an unmet requirement regardless of price. Choose unrelated and requirement.'
          assert.equal(response_format.json_schema.schema.properties.fit.description, hint)
          archived = current.replaceAll(
            hint,
            'Different toddler sizes. Mark unrelated and decline for an unmet requirement.',
          )
        }
        assert.equal(sha(archived), call.digest, test + ' ' + voice + ' ' + n)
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
const records = JSON.parse(readFileSync(new URL('./negotiations.json', import.meta.url), 'utf8'))
const counts = new Map()
let corrections = 0,
  calls = 0
for (const record of records) {
  const { scope, voice } = record
  const key = scope + '-' + voice
  const result = await testOne(fixtures[key], record)
  counts.set(key, (counts.get(key) || 0) + 1)
  const pass = scope === 'size' || scope === 'cross'
  assert.equal(result.status, pass ? 'No match' : 'Review', key)
  if (!pass) {
    assert.equal(result.adjustment, scope === 'little' ? 5 : scope === 'reverse' ? -8 : 0)
    assert.equal(result.window, scope === 'timing' ? 'Sunday afternoon' : 'Saturday morning')
  }
  const recommended = record.calls.at(-1).response.action === 'recommend'
  if (recommended === pass) {
    assert.equal(scope, 'size')
    corrections++
  }
  if (scope === 'size') assert.match(result.log.at(-1).text, /4T/)
  if (scope === 'little' && record.calls[0].response.action === 'offer')
    assert.equal(result.log[1].decision, 'counter')
  calls += record.calls.length
}
assert.equal(counts.size, 24)
for (const n of counts.values()) assert.equal(n, 10)
assert.equal(corrections, 25)
assert.equal(calls, 518)
assert.equal(sessions.size, 0)
await SQL.close()
console.log(
  'Passed 240 signed-out replays, 518 recorded model decisions, 25 blocked size conflicts, no new inference.',
)
