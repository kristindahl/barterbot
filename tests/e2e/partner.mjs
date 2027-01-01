import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { SQL, api, run, register, list, save, local, sessions, read } from './database.mjs'
import worker from '../../api/away.mjs'
import { create, login } from '../../public/exchange.js'
import { sites } from '../../public/partner.js'
import { openBrowser, visitor, healthy, site } from './browser.mjs'
after(() => SQL.close())
let session,
  bargaining = false,
  blocked = false,
  revoke = false,
  calls = 0
const contacts = [],
  rounds = []
globalThis.sessionStorage = { setItem: (_, v) => (session = v), getItem: () => session }
const endpoint = async (name) => {
  const source = read('../../api/family.mjs').replace(
    "const site = 'barterbot'",
    "const site = '" + name + "'",
  )
  return (await import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'))).default
}
const tick = async () => {
  let state, code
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
      json(data) {
        state = data
      },
      end() {},
    },
  )
  return { code, ...state }
}
const agent = {
  name: 'Pip',
  away: true,
  style: 'Balanced',
  voice: 'Collaborative',
  wishlist: [],
  cash: true,
  cap: 20,
  awayCash: true,
}
async function setup(prefix, grant = true, little = false) {
  const a = await register(prefix + '_a'),
    b = await register(prefix + '_b')
  const p = {
    cat: 'Baby & kids',
    kind: 'Clothes',
    title: 'Baby clothes',
    want: 'Alphabet blocks',
    value: 20,
    floor: 19,
  }
  await list(a, little ? { ...p, site: 'littleagain' } : p, 100)
  const y = await list(
    b,
    { ...p, title: 'Alphabet blocks', want: 'Baby clothes', site: 'littleagain', value: 25, kind: 'Toys' },
    102,
  )
  await save(a, (x) => {
    x.agent = little ? { ...agent, awayLittle: true, awayBarter: false } : { ...agent, awayPartner: true }
    x.wishes = [y.id]
  })
  await save(b, (x) => {
    x.agent = little ? { ...agent, awayLittle: grant, awayBarter: false } : { ...agent, awayPartner: grant }
  })
  return [a, b]
}
const logout = async (users) => {
  for (const u of users) await u.call('logout')
  assert.equal(sessions.size, 0)
}
async function loginAgain(u) {
  u.token = (await api(null, 'login', { handle: u.handle, password: u.password })).token
  u.call = (...args) => api(u.token, ...args)
}
globalThis.fetch = async (url, opts = {}) => {
  if (url.endsWith('/functions/v1/market'))
    return local(JSON.parse(opts.body), opts.headers.authorization?.slice(7))
  if (url.endsWith('/credits')) return Response.json({ balance: 1 })
  if (url.endsWith('/chat/completions')) {
    assert.equal(sessions.size, 0)
    const { messages } = JSON.parse(opts.body)
    assert.match(messages[0].content, /Judge the incoming item/)
    const data = JSON.parse(messages[1].content)
    assert.doesNotMatch(opts.body, /awayPartner|awayCash|floor|private|wishlist|\bcap\b/)
    calls++
    if (revoke)
      await run(
        "update bb_members set profile=jsonb_set(profile,'{agent,awayPartner}','false'),revision=revision+1 where handle='pause_b'",
      )
    return Response.json({
      choices: [
        {
          message: {
            content: JSON.stringify({
              fit: 'requested',
              basis: data.turns.length ? 'value' : 'item',
              action: (bargaining
                ? ['offer', 'counter_split', 'counter_price', 'recommend']
                : ['offer', 'counter_cash', 'recommend'])[data.turns.length],
              slot: data.possibleTimes[0],
            }),
          },
        },
      ],
      usage: { prompt_tokens: 500, completion_tokens: 30 },
    })
  }
  const u = new URL(url)
  const name = Object.keys(sites).find((k) => sites[k].origin === u.origin)
  assert(name)
  assert.equal(sessions.size, 0)
  assert.equal(opts.redirect, 'error')
  assert.equal(opts.credentials, 'omit')
  assert(!opts.headers?.authorization)
  contacts.push(name)
  if (blocked) return Response.json({}, { status: 503 })
  if (u.pathname !== '/api/family')
    return Response.json(
      JSON.parse(read((name === 'barterbot' ? '../../public' : '../../little') + u.pathname)),
    )
  const body = opts.body && JSON.parse(opts.body)
  if (body) {
    assert.deepEqual(Object.keys(body).sort(), ['id', 'protocol', 'receive', 'slot', 'value'])
    rounds.push(name)
  }
  let code, result
  await (
    await endpoint(name)
  )(
    { method: opts.method, body },
    {
      setHeader() {},
      status(n) {
        code = n
        return this
      },
      end() {},
      json(data) {
        result = data
      },
    },
  )
  return Response.json(result ?? {}, { status: code })
}
test('Both grants required, broken network costs nothing, real site handlers negotiate after logout, draft awaits two approvals', async () => {
  const users = await setup('swap', false),
    [a, b] = users
  await logout(users)
  assert.equal((await tick()).state, 'idle')
  assert.equal(contacts.length, 0)
  await loginAgain(b)
  await save(b, (p) => (p.agent.awayPartner = true))
  await logout([b])
  blocked = true
  assert.equal((await tick()).code, 503)
  assert.equal((await run('select * from bb_spend')).length, 0)
  blocked = false
  assert.equal((await tick()).saved, 1)
  assert.deepEqual(rounds, ['barterbot', 'littleagain', 'barterbot'])
  assert.equal(calls, 3)
  assert.equal((await tick()).state, 'idle')
  assert.equal((await run('select * from bb_spend where settled and background')).length, 1)
  assert.equal((await run('select * from bb_rooms')).length, 0)
  await loginAgain(a)
  await loginAgain(b)
  const [t] = (await a.call('history')).sessions
  assert(t.agreed && t.partner && t.away)
  assert.deepEqual(
    t.log.map((e) => e.source),
    ['structured', 'structured', 'structured'],
  )
  assert.match(t.log[1].text, /\$5/)
  assert.equal(t.adjustment, 5)
  assert.equal((await b.call('history')).sessions.length, 0)
  const browser = await openBrowser()
  try {
    const v = await visitor(browser, 390)
    let release, started
    const loading = new Promise((resolve) => {
      started = resolve
    })
    const ready = new Promise((resolve) => {
      release = resolve
    })
    await v.page.route('**/functions/v1/market', async (route) => {
      const req = route.request()
      if (req.method() === 'POST' && req.postDataJSON().action === 'activity') {
        started()
        await ready
      }
      await route.fallback()
    })
    await v.login(a)
    await loading
    try {
      await v.click('notices')
      await v.loc('dialog [role=status]').waitFor()
    } finally {
      release()
    }
    const notice = v.loc('dialog [data-do="away:' + t.key + '"]')
    await notice.waitFor()
    assert.match(await notice.innerText(), /Baby clothes ⇄ Alphabet blocks/)
    await v.click('close')
    await v.click('talk')
    const row = v.loc('[data-do="session:' + t.key + '"]')
    await row.waitFor()
    assert.match(await row.innerText(), /BarterBot × Little Again/)
    assert.match(await row.innerText(), /You add \$5/)
    for (const width of [320, 390, 540, 768]) {
      await v.page.setViewportSize({ width, height: 830 })
      await v.page.evaluate(() => document.fonts.ready)
      assert(
        await v
          .loc('nav')
          .first()
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      )
    }
    await v.click('agent')
    await v.click('session:' + t.key)
    await v.loc('[data-do="accept:' + t.key + '"]').waitFor()
    await v.page.goto(site + '/family.html')
    await v.click('inbox')
    await v.click('draft:' + t.key)
    assert.match(await v.loc('dialog').innerText(), /You add \$5/)
    await v.click('send')
    await v.page.waitForURL('**/room.html#*')
    healthy()
    await v.page.evaluate(async () => {
      await (await import('./exchange.js')).request({ action: 'logout' })
    })
  } finally {
    await browser.close()
  }
  const [room] = await b.call('inbox')
  assert.equal(room.status, 'Awaiting approval')
  await save(a, (p) => (p.agent.awayPartner = false))
  await b.call('approve', { token: room.key, version: 1, adjustment: 5 }, 409)
  await save(a, (p) => (p.agent.awayPartner = true))
  await b.call('approve', { token: room.key, version: 1, adjustment: 5 })
  assert.equal((await a.call('inbox'))[0].status, 'Reserved')
  await logout(users)
})
test('Revocation mid-negotiation stops before a second agent or a draft', async () => {
  const users = await setup('pause')
  await logout(users)
  const count = calls
  revoke = true
  const { failed } = await tick()
  assert.equal(failed, 1)
  assert.equal(calls, count + 1)
  assert.equal((await run('select * from bb_spend where not settled')).length, 0)
  assert.equal(
    (await run("select * from bb_history h join bb_members m on m.id=h.member where m.handle like 'pause%'"))
      .length,
    0,
  )
})

test('Little Again only: signed-out owners, no partner traffic, shared cap and two decisions', async () => {
  revoke = false
  const users = await setup('local', false, true)
  const [a, b] = users
  const startCalls = calls,
    startContacts = contacts.length
  await logout(users)
  assert.equal((await tick()).state, 'idle')
  await loginAgain(b)
  await save(b, (p) => (p.agent.awayLittle = true))
  await logout([b])
  await run(
    "insert into bb_spend(ticket,background,nano) values('aa443cf5-8d22-4e5d-91b3-8f20a2cd1923',true,800000000)",
  )
  assert.equal((await tick()).state, 'budget')
  assert.equal(calls, startCalls)
  await run("delete from bb_spend where ticket='aa443cf5-8d22-4e5d-91b3-8f20a2cd1923'")
  assert.equal((await tick()).saved, 1)
  assert.equal(calls, startCalls + 3)
  assert.equal(contacts.length, startContacts)
  assert.equal((await tick()).state, 'idle')
  await loginAgain(a)
  await loginAgain(b)
  const [t] = (await a.call('history')).sessions
  assert(t.agreed && t.away && !t.partner && t.snapshot.every((p) => p.site === 'littleagain'))
  assert.equal(t.adjustment, 5)
  assert.equal((await a.call('inbox')).length, 0)
  assert.equal((await b.call('history')).sessions.length, 0)
  const browser = await openBrowser()
  try {
    const c = await visitor(browser, 390)
    await c.page.goto('https://little-again.test/#negotiations')
    await c.fill('handle', a.handle)
    await c.fill('password', a.password)
    await c.loc('#login .solid').click()
    await c.click('notices')
    const alert = c.loc('[data-do="alert-draft:' + t.key + '"]')
    assert.match(await alert.innerText(), /Baby clothes ⇄ Alphabet blocks/)
    assert.match(await alert.innerText(), /Counteroffer to review/)
    await c.click('alert-draft:' + t.key)
    await c.loc('dialog .outcome-note').waitFor()
    await c.click('close')
    await c.click('brief-open')
    await c.loc('.brief-pair').waitFor()
    assert.match(await c.loc('.return-brief').innerText(), /Counteroffer to review/)
    if (process.env.BB_SNAPSHOTS)
      await c.page.screenshot({ path: process.env.BB_SNAPSHOTS + '/brief-la.png' })
    await c.click('brief-counter:' + t.key)
    await c.loc('dialog[open]').waitFor()
    await c.click('close')
    await c.click('negotiations')
    await c.page.waitForURL('**/#negotiations')
    await save(a, (p) => (p.agent.awayLittle = false))
    await c.page.reload()
    await c.click('draft:' + t.key)
    assert.equal(await c.loc('[data-do=send]').count(), 0)
    assert.match(await c.loc('dialog').innerText(), /Counteroffer paused/)
    await save(a, (p) => (p.agent.awayLittle = true))
    await c.page.reload()
    await c.click('draft:' + t.key)
    await c.click('send')
    await c.page.waitForURL('**/room.html#*')
    await c.page.evaluate(async () => (await import('./exchange.js')).request({ action: 'logout' }))
    healthy()
  } finally {
    await browser.close()
  }
  const [room] = await b.call('inbox')
  assert.equal(room.status, 'Awaiting approval')
  await save(b, (p) => (p.agent.awayLittle = false))
  await b.call('approve', { token: room.key, version: 1, adjustment: 5 }, 409)
  await save(b, (p) => (p.agent.awayLittle = true))
  await b.call('approve', { token: room.key, version: 1, adjustment: 5 })
  assert.equal((await a.call('inbox'))[0].status, 'Reserved')
  await logout(users)
})

test('Agent questions respect owner identity, expiry, cancellation, opt-out and one follow-up', async () => {
  for (const branch of [
    'expiry',
    'optout',
    'cancel',
    'unclear',
    'browser',
    'edit',
    'noask',
    'noreceive',
    'family',
  ]) {
    await run('begin')
    try {
      await run("update bb_members set profile=profile-'agent'")
      const users = await setup('qa_' + branch, true, true)
      const [a, b] = users
      await save(a, (p) => {
        p.agent.askDetails = branch !== 'noask'
        p.mine[0].want = 'Alphabet blocks for ages 3–5'
      })
      await save(b, (p) => {
        p.agent.receiveDetails = branch !== 'noreceive'
      })
      await logout(users)
      if (branch.startsWith('no')) {
        await tick()
        await loginAgain(b)
        assert.equal((await b.call('inbox')).length, 0)
        await logout([b])
        continue
      }
      const start = calls
      assert.equal((await tick()).state, 'idle')
      assert.equal((await tick()).state, 'idle')
      await loginAgain(a)
      const [thread] = await a.call('inbox')
      assert.equal(thread.detailState, 'Waiting for details')
      const token = thread.key
      const data = { token, version: 1, text: '3–5 years' }
      await a.call('answerDetail', data, 403)
      if (branch === 'cancel') await a.call('stopQuestion', { token, version: 1 })
      await logout([a])
      if (branch === 'browser' || branch === 'family') {
        const browser = await openBrowser()
        try {
          const v = await visitor(browser, 390)
          if (branch === 'family') {
            const { familySite } = await import('./browser.mjs')
            await v.page.goto(familySite + '/#inbox')
            await v.fill('handle', b.handle)
            await v.fill('password', b.password)
            await v.loc('#login button.solid').click()
            await v.loc('header [data-do=account]').waitFor()
            await v.page.goto(familySite + '/room.html#' + token)
          } else {
            await v.login(b)
            await v.page.goto(site + '/room.html#' + token)
          }
          await v.loc('#detail-answer').fill(data.text)
          await v.loc('[data-action=answerDetail]').click()
          await v.page
            .getByText(/Ready to resume/)
            .first()
            .waitFor()
          await v.page.evaluate(async () => (await import('./exchange.js')).request({ action: 'logout' }))
          healthy()
        } finally {
          await browser.close()
        }
        assert.equal(sessions.size, 0)
        assert.equal(calls, start)
        continue
      }
      await loginAgain(b)
      if (branch === 'expiry') {
        await run('update bb_rooms set room=room||\'{"until":1}\'::jsonb where id=$1', [token])
        assert.equal((await b.call('inbox'))[0].detailState, 'Expired')
        await b.call('answerDetail', data, 409)
        await b.call('message', { ...data, text: 'Thanks anyway!' })
      } else if (branch === 'unclear') {
        const next = await b.call('answerDetail', { ...data, text: 'Not sure' })
        assert(next.room.followed)
        await b.call('answerDetail', data, 409)
        const end = await b.call('answerDetail', { ...data, version: 2, text: 'Maybe 3–5 years' })
        assert.equal(end.room.messages.filter((m) => m.agent).length, 2)
        assert.equal(end.room.detailState, 'Closed')
      } else {
        if (branch === 'edit') {
          await save(b, (p) => {
            p.wishes = [crypto.randomUUID()]
          })
          const [updated] = await b.call('inbox')
          assert.equal(updated.detailState, 'Waiting for details')
          const r = await b.call('answerDetail', { ...data, version: 2 })
          assert.equal(r.room.detailState, 'Ready to resume')
          await save(b, (p) => {
            p.mine[0].desc = 'Now has a missing piece'
          })
        }
        if (branch === 'optout')
          await save(b, (p) => {
            p.agent.receiveDetails = false
          })
        assert.equal((await b.call('inbox'))[0].detailState, 'Closed')
        await b.call('answerDetail', data, 409)
      }
      await logout([b])
      assert.equal((await tick()).state, 'idle')
      assert.equal(calls, start)
    } finally {
      await run('rollback')
    }
  }
})

test('The fourth cross-site turn checks the final rounded price with the receiving site', async () => {
  await run('begin')
  try {
    const users = await setup('priced')
    await logout(users)
    const before = calls
    rounds.length = 0
    bargaining = true
    assert.equal((await tick()).saved, 1)
    assert.equal(calls - before, 4)
    assert.deepEqual(rounds, ['barterbot', 'littleagain', 'barterbot', 'littleagain'])
    assert.equal(sessions.size, 0)
    await loginAgain(users[0])
    const [draft] = (await users[0].call('history')).sessions
    assert(draft.agreed && draft.partner && draft.away)
    assert.deepEqual(draft.log.map((m) => m.decision), ['offer', 'counter', 'counter', 'recommend'])
    assert.match(draft.log[1].terms, /You add \$3 at pickup/)
    assert.match(draft.log[2].terms, /You add \$2 at pickup/)
    assert.equal(draft.adjustment, 2)
    await logout([users[0]])
  } finally {
    bargaining = false
    await run('rollback')
  }
})
