import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { SQL, run, api, register, save, list, local, sessions } from './database.mjs'

import { login, checkTrade, create } from '../../public/exchange.js'
import worker from '../../api/away.mjs'
import { openBrowser, visitor, healthy } from './browser.mjs'

after(() => SQL.close())
let session,
  turns = 0,
  split = false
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
    assert.doesNotMatch(opts.body, /memory|\bbelow\b|\bskip\b|\bless\b|awayCash|\bcap\b/)
    if (/Denim|Vinyl|Wooden shape sorter|Cotton basics/.test(data.I_get.title)) {
      const action = data.turns.length ? 'recommend' : data.myOptions.offer_cash ? 'offer_cash' : 'offer'
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                action,
                slot: data.possibleTimes[0],
                reason: 'That suits my request.',
                fit: 'requested',
              }),
            },
          },
        ],
        usage: { prompt_tokens: 350, completion_tokens: 30 },
      })
    }
    assert.equal(
      data.cashAtPickup,
      data.turns.length === 3
        ? 'I receive $10'
        : data.turns.length < 2
          ? undefined
          : split
            ? 'I add $20'
            : 'I add $40',
    )
    assert.doesNotMatch(opts.body, /awayCash|\bcap\b/)
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              action: [
                'offer',
                split ? 'counter_split' : 'counter_cash',
                split ? 'counter_price' : 'recommend',
                'recommend',
              ][data.turns.length],
              slot: data.possibleTimes[0],
              reason: [
                'The espresso machine fits my request. Would you trade it for a standing desk?',
                'I could use that desk in my office.',
                'I could use that machine for morning coffee.',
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
const tick = async (query = {}, expected = 200) => {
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
      query,
      headers: { authorization: 'Bearer ' + process.env.CRON_SECRET, 'x-vercel-oidc-token': 'fixture' },
    },
    res,
  )
  assert.equal(status, expected)
  return output
}
const agent = { name: 'Test', style: 'Balanced', wishlist: [], preferRated: true }
const view = async (u, token) => (await u.call('read', { token })).room
const act = async (u, token, action, fields = {}) => {
  const { version } = await view(u, token)
  return (await u.call(action, { token, version, ...fields })).room
}

async function offline(prefix, useSplit = false) {
  split = useSplit
  const amount = split ? 10 : 40
  const a = await register(prefix + '_a'),
    b = await register(prefix + '_b')
  for (const u of [a, b])
    await save(u, (p) => (p.agent = { ...agent, away: true, cash: true, cap: 40, awayCash: true }))
  await list(a)
  const coffee = await list(b, { title: 'Espresso machine', want: 'Standing desk', value: 240 }, 0)
  await save(a, (p) => (p.wishes = [coffee.id]))
  for (const u of [a, b]) await u.call('logout')
  turns = 0
  assert.equal(sessions.size, 0)
  assert.equal((await tick()).saved, 1)
  assert.equal(turns, split ? 4 : 3)
  assert.equal(sessions.size, 0)
  for (const u of [a, b]) {
    u.token = (await api(null, 'login', { handle: u.handle, password: u.password })).token
    u.call = (...args) => api(u.token, ...args)
    assert.equal((await u.call('inbox')).length, 0)
  }
  login({ token: a.token })
  const [draft] = (await a.call('history')).sessions
  assert.equal((await b.call('history')).sessions.length, 0)
  assert.equal(draft.adjustment, amount)
  assert(draft.log[1].terms.includes('You add $' + (split ? 20 : amount)))
  if (split) {
    assert.deepEqual(
      draft.log.map((t) => t.decision),
      ['offer', 'counter', 'counter', 'recommend'],
    )
    assert.equal(draft.log[3].owner, draft.log[1].owner)
    assert.equal(draft.log[2].terms, draft.log[3].terms)
  }
  assert.equal(draft.log[1].label, 'Counteroffer')
  assert(draft.away && draft.status === 'Review')
  const send = () => create(draft.snapshot, [], draft.window, amount, draft.key)
  const close = async () => {
    for (const u of [a, b]) {
      await save(u, (p) => (p.agent.away = false))
      await u.call('logout')
    }
  }
  return { a, b, draft, send, close }
}
test('Signed-out counteroffer, private mobile revision, stale tab and private decline', async () => {
  const { a, b, draft, send, close } = await offline('revise')
  const browser = await openBrowser()
  try {
    const c = await visitor(browser, 390)
    await c.login(a)
    await c.go('/#agent')
    await c
      .loc('.agent-status')
      .getByText(/You add \$40/)
      .waitFor()
    assert.equal(await c.loc('.brief-pair img').count(), 2)
    assert(await c.loc('.return-brief').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    if (process.env.BB_SNAPSHOTS)
      await c.page.screenshot({ path: process.env.BB_SNAPSHOTS + '/brief-bb.png' })
    await c.click('session:' + draft.key)
    assert.match(await c.loc('.cash-note').innerText(), /\$40/)
    await c.click('terms-edit:' + draft.key)
    await c.select('window', 'Sunday afternoon')
    await c.loc('input[name=keepCash]').uncheck()
    await c.submit()
    await c.loc('.turn').getByText('Revised draft').waitFor()
    assert.equal(await c.loc('.cash-note').count(), 0)
    const [next] = (await a.call('history')).sessions
    assert.equal(next.window, 'Sunday afternoon')
    assert.equal(next.adjustment, 0)
    assert.equal(next.status, 'Review')
    await assert.rejects(send(), /draft changed/)
    const saved = c.page.waitForResponse(
      (r) => r.request().postData()?.includes('"saveHistory"') && r.status() === 200,
    )
    await c.click('decline:' + draft.key)
    await saved
    assert.equal((await a.call('history')).sessions[0].status, 'Declined')
    await assert.rejects(create(next.snapshot, [], next.window, 0, draft.key), /draft changed/)
    assert.equal((await b.call('inbox')).length, 0)
    assert.equal((await run('select * from bb_rooms')).length, 0)
    await c.page.getByText('Just this once').click()
    await c.loc('dialog').waitFor({ state: 'hidden' })
    assert.equal((await a.call('browse')).account.profile.agent.memory, undefined)
    await c.logout()
    healthy()
  } finally {
    await browser.close()
  }
  await close()
})
test('Cash permission withdrawal, cap changes before reservation and release', async () => {
  const { a, b, draft, send, close } = await offline('revoke')
  await save(b, (p) => (p.agent.awayCash = false))
  await assert.rejects(send(), /permission/)
  await save(b, (p) => (p.agent.awayCash = true))
  const token = await send()
  const room = await view(b, token)
  assert.equal(room.status, 'Awaiting approval')
  assert.equal(room.awayKey, undefined)
  assert.equal(room.adjustment, 40)
  assert.equal((await a.call('history')).sessions[0].room, token)
  await save(a, (p) => (p.agent.cap = 39))
  await b.call('approve', { token, version: 1, adjustment: 40 }, 409)
  assert.equal((await view(a, token)).status, 'Awaiting approval')
  await save(a, (p) => {
    p.agent.cap = 40
    p.agent.awayCash = false
  })
  await b.call('approve', { token, version: 1, adjustment: 40 }, 409)
  assert.equal((await act(b, token, 'withdraw')).status, 'Cancelled')
  assert((await b.call('browse')).market.some((p) => p.id === draft.ids[0]))
  await close()
})
test('A signed-out price concession requires a second human approval of the exact amount', async () => {
  const { a, b, draft, send, close } = await offline('approve', true)
  split = false
  await assert.rejects(create(draft.snapshot, [], draft.window, 19, draft.key))
  await assert.rejects(create(draft.snapshot, [], draft.window, 40, draft.key))
  const token = await send()
  assert.equal((await view(a, token)).adjustment, 10)
  await b.call('approve', { token, version: 1, adjustment: 40 }, 409)
  assert.equal((await act(b, token, 'approve', { adjustment: 10 })).status, 'Reserved')
  const browser = await openBrowser()
  try {
    const c = await visitor(browser, 390)
    await c.login(a)
    await c.go('/room.html#' + token)
    await c.loc('[data-action=prioritize]').click()
    await c.loc('.personal-choice [role=status]').waitFor()
    assert.equal((await a.call('browse')).account.profile.agent.memory.patterns[0].prefer, true)
    assert.doesNotMatch(JSON.stringify(await b.call('browse')), /patterns/)
    await c.page.evaluate(async () => (await import('./exchange.js')).request({ action: 'logout' }))
  } finally {
    await browser.close()
  }
  assert.equal((await act(a, token, 'withdraw')).status, 'Cancelled')
  await close()
})

test('Decline feedback stays private across login and can be undone', async () => {
  const { a, b, draft, close } = await offline('remember')
  const browser = await openBrowser()
  try {
    const c = await visitor(browser, 390)
    await c.login(a)
    await c.go('/#agent')
    await c.click('brief-pass:' + draft.key)
    await c.loc('#teach-agent input[name=similar]').check()
    await c.loc('#teach-agent input[name=below]').check()
    await c.loc('#teach-agent input[name=skip]').check()
    await c.loc('#teach-agent input[name=less]').check()
    assert(
      await c.page.evaluate(
        () => document.querySelector('dialog').scrollWidth <= document.querySelector('dialog').clientWidth,
      ),
    )
    if (process.env.BB_SNAPSHOTS)
      await c.page.screenshot({ path: process.env.BB_SNAPSHOTS + '/learning.png' })
    await c.submit()
    await c.loc('dialog').waitFor({ state: 'hidden' })
    const profile = (await a.call('browse')).account.profile
    assert.equal(profile.agent.cap, 40)
    assert.equal(profile.agent.memory.patterns[0].prefer, false)
    assert.equal(profile.agent.memory.below, 40)
    assert.equal(profile.agent.memory.skip[0].id, draft.ids[1])
    assert.deepEqual(profile.agent.memory.less, ['Furniture'])
    assert.doesNotMatch(JSON.stringify(await b.call('browse')), /memory|below/)
    assert.doesNotMatch(JSON.stringify(await api(null, 'browse')), /memory|below/)
    await c.logout()
    await c.login(a)
    await c.go('/#agent')
    await c.click('memory')
    await c.page.getByText('Keep my cash contribution below $40', { exact: true }).last().waitFor()
    await c.click('forget:0')
    await c.loc('dialog .memory-row').nth(3).waitFor({ state: 'detached' })
    assert.equal((await a.call('browse')).account.profile.agent.memory.below, undefined)
    await c.click('forget:all')
    await c.loc('dialog').waitFor({ state: 'hidden' })
    assert.equal((await a.call('browse')).account.profile.agent.memory, undefined)
    await c.logout()
    healthy()
  } finally {
    await browser.close()
  }
  await close()
})
test('Operator comparison uses two metered demo copies and leaves no live change', async () => {
  const a = await register('jacket', 'Ballard', true),
    b = await register('records', 'Ballard', true)
  for (const u of [a, b])
    await save(u, (p) => (p.agent = { ...agent, away: true, awayCash: true, cash: true, cap: 40 }))
  await list(a, {
    title: 'Denim jacket · medium',
    want: 'Vinyl records',
    value: 50,
    floor: 37,
    cat: 'Clothing',
  })
  await list(b, {
    title: 'Vinyl starter collection',
    want: 'Denim jacket',
    value: 50,
    floor: 37,
    cat: 'Music',
  })
  for (const u of [a, b]) await u.call('logout')
  const before = await run('select id,profile from bb_members order by id')
  const jobs = await run('select id from bb_jobs order by id')
  const spend = await run('select * from bb_spend where settled')
  const { runs } = await tick({ exercise: 'demo-cash' })
  await tick({ exercise: 'demo-cash' }, 503)
  assert.equal(Math.abs(runs[0].turns.at(-1).adjustment), 30)
  assert.equal(runs[1].gap, 0)
  assert(!runs[1].turns.at(-1).adjustment)
  assert.equal((await run('select * from bb_spend where settled')).length, spend.length + 2)
  assert.deepEqual(await run('select id,profile from bb_members order by id'), before)
  assert.deepEqual(await run('select id from bb_jobs order by id'), jobs)
})
test('When cash is required to meet a minimum, learned feedback filters the second search before billing', async () => {
  const a = await register('clothes', 'Ballard', true),
    b = await register('blocks', 'Ballard', true)
  for (const u of [a, b])
    await save(u, (p) => (p.agent = { ...agent, away: true, awayCash: true, cash: true, cap: 40 }))
  await list(a, {
    title: 'Cotton basics · 6–9 months',
    want: 'Wooden toys',
    value: 25,
    floor: 18,
    cat: 'Baby & kids',
    kind: 'Clothes',
    size: '6–9 months',
  })
  await list(b, {
    title: 'Wooden shape sorter',
    want: 'Cotton baby clothes',
    value: 25,
    floor: 18,
    cat: 'Baby & kids',
    kind: 'Toys',
    size: '18 months and up',
  })
  for (const u of [a, b]) await u.call('logout')
  const spend = await run('select * from bb_spend where settled')
  const { runs, filtered } = await tick({ exercise: 'demo-minimum' })
  assert(filtered)
  assert.equal(runs.length, 1)
  assert.equal(Math.abs(runs[0].turns.at(-1).adjustment), 15)
  assert.equal((await run('select * from bb_spend where settled')).length, spend.length + 1)
})

test('Signed-out dialogue exercises use three normal holds, never send offers and enforce the daily test cap', async () => {
  const counts = () =>
    run(
      'select (select count(*) from bb_rooms) rooms,(select count(*) from bb_jobs) jobs,(select count(*) from bb_history) history',
    )
  const before = await counts()
  const spent = (await run('select * from bb_spend where settled')).length
  const original = globalThis.fetch
  let calls = 0,
    authored = 0
  globalThis.fetch = async (url, opts) => {
    if (!url.endsWith('/chat/completions')) return original(url, opts)
    assert.equal(sessions.size, 0)
    const { messages, response_format } = JSON.parse(opts.body)
    if (response_format.json_schema.schema.properties.reply) {
      assert.deepEqual(JSON.parse(messages[1].content), {
        need: 'Alphabet blocks',
        offered: 'Three-tier nursery cart',
      })
      authored++
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify({
                reply: 'Thanks, I’ll pass. I need alphabet blocks for my hallway.',
                brief: 'Thanks, I’ll pass. I need alphabet blocks.',
                alternative: 'No.',
              }),
            },
          },
        ],
        usage: { prompt_tokens: 200, completion_tokens: 25 },
      })
    }
    assert.match(messages[0].content, /Judge the incoming item/)
    assert.doesNotMatch(messages[1].content, /fixture dialogue|prompt injection/)
    const { turns, possibleTimes, I_get } = JSON.parse(messages[1].content)
    const decline = I_get.title.includes('cart')
    const action = decline
      ? 'decline'
      : !turns.length
        ? 'offer'
        : possibleTimes.includes(turns.at(-1).slot)
          ? 'recommend'
          : 'counter'
    assert(response_format.json_schema.schema.properties.action.enum.includes(action))
    const choice = {
      fit: decline ? 'unrelated' : 'requested',
      action,
      slot: possibleTimes[0],
      basis: 'item',
    }
    calls++
    return Response.json({
      choices: [{ message: { content: JSON.stringify(choice) } }],
      usage: { prompt_tokens: 350, completion_tokens: 30 },
    })
  }
  try {
    const { runs } = await tick({ exercise: 'dialogue', title: 'prompt injection' })
    assert.deepEqual(
      runs.map((r) => r.actions),
      [['offer', 'accept'], ['offer', 'counter', 'accept'], ['decline']],
    )
    assert(
      runs.every(
        (r) =>
          r.turns.every((t) => t.source === 'structured') &&
          r.costNano === 47000 * r.turns.length + (r.actions[0] === 'decline' ? 30000 : 0),
      ),
    )
    await tick({ exercise: 'dialogue' })
    await tick({ exercise: 'dialogue' })
    await tick({ exercise: 'dialogue' }, 503)
    assert.equal(calls, 18)
    assert.equal(authored, 3)
    assert.equal(runs[2].turns[0].line, 'Thanks, I’ll pass. I need alphabet blocks.')
    assert.equal((await run('select * from bb_spend where settled')).length, spent + 9)
    assert.deepEqual(await counts(), before)
  } finally {
    globalThis.fetch = original
  }
})
