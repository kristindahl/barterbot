import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { SQL, api, register, list, save, read, run } from './database.mjs'
import { openBrowser, visitor, healthy, site, familySite } from './browser.mjs'
import { away } from './database.mjs'
import { defaultsForAgent } from '../../public/matching.js'
import { sites } from '../../public/partner.js'
import catalog from '../../api/family.mjs'
after(() => SQL.close())
const family = 'littleagain',
  peer = sites[family].origin
for (const provider of ['google', 'facebook']) {
  test(provider + ' keeps the same member across two origins and separate sessions', async () => {
    const browser = await openBrowser()
    try {
      const c = await visitor(browser, 375)
      const { page, loc, click, fill, calls } = c
      const first = provider === 'google' ? site : familySite
      const second = first === site ? familySite : site
      const enter = async (origin) => {
        await page.goto(origin + (origin === familySite && origin === second ? '/#mine' : '/#login'))
        if (origin === familySite) {
          await loc('#providers button').first().waitFor()
          assert.equal(await loc('#providers button').count(), 2)
          assert(
            await page.evaluate(
              () =>
                document.querySelector('dialog').scrollWidth <= document.querySelector('dialog').clientWidth,
            ),
          )
        }
        await click('social:' + provider)
      }
      await enter(first)
      await loc(first === site ? '#profile' : '#review').waitFor()
      await fill('handle', 'shared_' + provider)
      await fill('name', 'Robin Shared')
      if (first === site) await c.submit()
      else {
        await fill('area', 'Boston, MA')
        await loc('#review input[type=checkbox]').check()
        await loc('#review button.solid').click()
      }
      await loc(first === site ? '#profile' : '#review').waitFor({ state: 'hidden' })
      if (await loc('dialog[open]').count()) await click('close')
      const writes = () => calls.filter((r) => ['save', 'profile', 'register'].includes(r.action)).length
      const count = writes()
      const member = () =>
        run('select id, revision, profile from bb_members where handle=$1', ['shared_' + provider])
      const before = await member()
      assert.equal(before.length, 1)
      if (first === familySite) assert.equal(before[0].profile.area, 'Boston, MA')
      await enter(second)
      await loc(second === site ? '#tools [data-do=account]' : 'header [data-do=account]').waitFor()
      assert.equal(page.url(), second + (second === familySite ? '/#mine' : '/'))
      if (second === familySite) await loc('.ownership .empty').waitFor()
      await click('account')
      const details = await loc('dialog[open]').innerText()
      assert.match(details, /Robin Shared/)
      assert(details.includes('@shared_' + provider))
      assert.deepEqual(await member(), before)
      assert.equal(writes(), count)
      assert.equal(calls.filter((r) => r.action === 'social' && r.status === 200).length, 2)
      await click('logout')
      await loc('header [data-do=login]').first().waitFor()
      await page.goto(first + '/')
      await loc('header [data-do=account]').first().waitFor()
      healthy()
    } finally {
      await browser.close()
    }
  })
}
test('Canceled social login stays on Little Again with password sign-in available', async () => {
  const browser = await openBrowser()
  try {
    const { page, click, loc, calls } = await visitor(browser, 390)
    await page.route('**/auth/v1/authorize?*', (route) =>
      route.fulfill({
        status: 302,
        headers: { location: familySite + '/?error=access_denied' },
      }),
    )
    await page.goto(familySite + '/#login')
    await click('social:google')
    await loc('dialog[open] #error:not(:empty)').waitFor()
    assert.equal(page.url(), familySite + '/')
    assert(await loc('#login [name=password]').isVisible())
    assert(!calls.some((r) => r.action === 'social'))
    healthy()
  } finally {
    await browser.close()
  }
})
const newItem = {
  cat: 'Baby & kids',
  kind: 'Toys',
  title: 'Wooden toys',
  want: 'Cotton basics',
  value: 40,
  floor: 30,
  site: family,
}
test('Separate catalogs, explicit contact, exact network, counteroffer and two human approvals', async () => {
  const a = await register('family_a'),
    b = await register('family_b')
  const agent = { ...defaultsForAgent(), cash: true, cap: 20, away: true, awayCash: true }
  for (const u of [a, b]) await save(u, (p) => (p.agent = agent))
  const mine = await list(
    a,
    {
      ...newItem,
      site: undefined,
      title: 'Cotton basics',
      want: 'Wooden toys',
      value: 25,
      floor: 20,
      kind: 'Clothes',
    },
    100,
  )
  const other = await list(b, newItem, 102)
  const bb = (await api(null, 'browse')).market,
    la = (await api(null, 'browse', { site: family })).market
  assert.deepEqual(
    bb.map((p) => p.id),
    [mine.id],
  )
  assert.deepEqual(
    la.map((p) => p.id),
    [other.id],
  )
  const { account } = await b.call('browse')
  const members = [(await a.call('browse')).account, account]
  assert.equal(away.pairs(members, new Set(), new Set()).length, 0)
  delete account.profile.mine[0].site
  await b.call('save', { profile: account.profile, revision: account.revision }, 400)
  const requests = []
  const browser = await openBrowser()
  try {
    const { page, click, loc, login, model, calls } = await visitor(browser, 390)
    let invalid = true
    await page.route(peer + '/**', async (route) => {
      const req = route.request(),
        path = new URL(req.url()).pathname
      requests.push([
        path,
        req.method(),
        !!(req.headers().authorization || req.headers().cookie || req.headers().referer),
      ])
      const json =
        path === '/api/family'
          ? { site: family, protocol: 'family-swap/1', items: la }
          : JSON.parse(read('../../little' + path))
      if (invalid && path === '/agent-manifest.json') json.networks[0].name = 'other'
      return route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } })
    })
    await login(a)
    await page.goto(site + '/family.html')
    await click('consent')
    await click('close')
    assert.equal(requests.length, 0)
    await click('consent')
    await click('connect')
    await loc('#error:not(:empty)').waitFor()
    assert.match(await loc('#error').innerText(), /No published network/)
    assert.equal(requests.length, 1)
    invalid = false
    await click('connect')
    await loc('.card').first().click()
    await loc('#negotiate button').click()
    await loc('#result:not(:empty),#error:not(:empty)').waitFor()
    assert.equal(await loc('#error').innerText(), '')
    assert.match(await loc('#result').innerText(), /You add \$15/)
    assert.equal(model.length, 4)
    assert(!calls.some((c) => c.action === 'create'))
    assert(
      requests.every(
        ([path, m, sensitive]) =>
          m === 'GET' &&
          !sensitive &&
          ['/agent-manifest.json', '/links.json', '/littleagain.network.json', '/api/family'].includes(path),
      ),
    )
    await click('send')
    await page.waitForURL('**/room.html#*')
    const [room] = await b.call('inbox')
    assert.equal(room.status, 'Awaiting approval')
    assert.equal(room.adjustment, 15)
    await b.call('approve', { token: room.key, version: 1, adjustment: 5 }, 409)
    const recipient = await visitor(browser, 1060)
    await recipient.page.goto(familySite + '/#trades')
    await recipient.fill('handle', b.handle)
    await recipient.fill('password', b.password)
    await recipient.loc('#login button.solid').click()
    await recipient.loc('header [data-do=account]').waitFor()
    await recipient.page.goto(familySite + '/room.html#' + room.key)
    await recipient.loc('[data-action=approve]').waitFor()
    assert.match(await recipient.loc('.cash-note').innerText(), /\$15 at pickup/)
    assert.equal(await recipient.loc('[data-action=receive]').count(), 0)
    await recipient.act('approve')
    await recipient.loc('[data-action=receive]').waitFor()
    assert.equal((await a.call('inbox'))[0].status, 'Reserved')
    await recipient.act('receive')
    await recipient.loc('[data-action=receive]').waitFor({ state: 'hidden' })
    assert.equal((await a.call('inbox'))[0].status, 'Reserved')
    await page.reload()
    await loc('[data-action=receive]').click()
    await page.getByText(/Everyone has confirmed/).waitFor()
    assert.equal((await b.call('inbox'))[0].status, 'Completed')
    healthy()
  } finally {
    await browser.close()
  }
})
test('Public inventory omits account data and private terms', async () => {
  const old = globalThis.fetch
  try {
    globalThis.fetch = async () =>
      Response.json({
        market: [
          { ...newItem, site: undefined, handle: 'secret', owner: 'private', cap: 10 },
          { ...newItem },
          { ...newItem, site: undefined, cat: 'Furniture' },
        ],
      })
    let body
    await catalog(
      { method: 'GET' },
      {
        setHeader() {},
        status() {
          return this
        },
        json(v) {
          body = v
        },
      },
    )
    assert.equal(body.items.length, 1)
    assert.doesNotMatch(JSON.stringify(body), /owner|handle|floor|cap/)
  } finally {
    globalThis.fetch = old
  }
})

test('Little Again registration, posting, local negotiation and catalog separation on mobile', async () => {
  const owner = await register('family_c', 'Boston, MA')
  const listing = await list(owner, { ...newItem, title: 'Alphabet blocks', value: 25, floor: 18 }, 102)
  const browser = await openBrowser()
  try {
    const { page, click, loc, fill, model } = await visitor(browser, 375)
    const requested = []
    page.on('request', (r) => {
      if (new URL(r.url()).origin === peer) requested.push(r.url())
    })
    await page.route(site + '/**', async (route) => {
      const path = new URL(route.request().url()).pathname
      if (path === '/playroom.jpg') return route.fulfill({ status: 204 })
      if (
        ![
          '/',
          '/littleagain.network.json',
          '/agent-manifest.json',
          '/links.json',
          '/members/links.json',
          '/members/agent-manifest.json',
          '/members/neighbor.network.json',
        ].includes(path)
      )
        return route.fallback()
      return route.fulfill({
        body: read('../../little' + (path === '/' ? '/index.html' : path)),
        contentType: path === '/' ? 'text/html' : 'application/json',
      })
    })
    await page.goto(site + '/')
    await loc('.card').first().waitFor()
    await click('filter:Books')
    assert.equal(await loc('.card').count(), 0)
    await loc('#reset').click()
    await loc('.search input').fill('Alphabet')
    assert.equal(await loc('.card').count(), 1)
    await loc('.bookmark').click()
    await page.reload()
    await loc('#saved').click()
    assert.equal(await loc('.card').count(), 1)
    await loc('.bookmark').click()
    assert.equal(await loc('.card').count(), 0)
    await loc('#reset').click()
    await loc('#location').click()
    await fill('area', 'boston ma')
    await loc('#region .solid').click()
    assert.match(await loc('#location').innerText(), /Boston, MA/)
    assert.equal(await loc('.card').count(), 1)
    await click('login')
    await click('register')
    await fill('handle', 'new_parent')
    await fill('area', 'Boston, MA')
    await fill('password', crypto.randomUUID())
    await loc('#register input[type=checkbox]').check()
    await loc('#register button.solid').click()
    await loc('[data-do=account]').waitFor()
    await click('post')
    await loc('[name=image]').setInputFiles(new URL('../../public/photos/100.jpg', import.meta.url).pathname)
    for (const [key, val] of Object.entries({
      title: 'Cotton basics',
      value: '25',
      floor: '18',
      size: '6 months',
      desc: 'Clean layers',
      want: 'Alphabet blocks',
    }))
      await fill(key, val)
    await loc('#post button.solid').click()
    await loc('button[data-do^="toggle:"]').waitFor()
    assert(!(await api(null, 'browse')).market.some((p) => p.desc === 'Clean layers'))
    assert((await api(null, 'browse', { site: family })).market.some((p) => p.desc === 'Clean layers'))
    const published = (await api(null, 'browse', { site: family })).market.find(
      (p) => p.desc === 'Clean layers',
    )
    const id = published.id
    await click('inspect:' + id)
    assert.match(await loc('dialog').innerText(), /minimum of \$18/)
    await loc('dialog [data-do^="edit:"]').click()
    assert.equal(await loc('[name=title]').inputValue(), 'Cotton basics')
    assert.equal(await loc('#photo-strip img').count(), 1)
    await fill('floor', '26')
    await loc('#post .solid').click()
    await loc('#error:not(:empty)').waitFor()
    await fill('floor', '16')
    await fill('desc', 'Clean cotton layers')
    await fill('brand', 'Handmade')
    await loc('#post .solid').click()
    await loc('dialog').waitFor({ state: 'hidden' })
    const checkItem = async () =>
      (await api(null, 'browse', { site: family })).market.find((x) => x.id === id)
    const changed = await checkItem()
    assert.equal(changed.desc, 'Clean cotton layers')
    assert.equal(changed.brand, 'Handmade')
    assert.deepEqual(changed.photos, published.photos)
    assert(!('floor' in changed))
    await click('toggle:' + id)
    await loc('.owned small').filter({ hasText: 'Hidden' }).waitFor()
    assert.equal(await checkItem(), undefined)
    await page.reload()
    await loc('.owned small').filter({ hasText: 'Hidden' }).waitFor()
    assert.equal(await loc('[data-do^="find:"]').count(), 0)
    await click('toggle:' + id)
    await loc('.owned small').filter({ hasText: 'Active' }).waitFor()
    assert(await checkItem())
    await click('find:' + id)
    await click('match:' + id + ':' + listing.id)
    assert.equal(await loc('#negotiate [name=mine]').inputValue(), id)
    await loc('#negotiate button').click()
    await loc('#result:not(:empty),#error:not(:empty)').waitFor()
    assert.equal(await loc('#error').innerText(), '')
    assert.equal(model.length, 2)
    assert.match(await loc('#result').innerText(), /No cash/)
    await click('close')
    await click('negotiations')
    await loc('.feed .activity-row').waitFor()
    await page.reload()
    await loc('.feed .activity-row').click()
    await loc('dialog [data-do^="revise:"]').click()
    await loc('#revise select').selectOption('Sunday afternoon')
    await loc('#revise button.solid').click()
    await loc('dialog').getByText('Revised draft').waitFor()
    assert.equal((await owner.call('inbox')).length, 0)
    await click('send')
    await page.waitForURL('**/room.html#*')
    const roomUrl = page.url()
    assert.equal((await owner.call('inbox'))[0].window, 'Sunday afternoon')
    await page.goto(site + '/#negotiations')
    await loc('.feed .activity-row').filter({ hasText: 'Awaiting approval' }).waitFor()
    await click('mine')
    await loc('.owned small').filter({ hasText: 'Awaiting approval' }).waitFor()
    assert.equal(await loc('[data-do^="edit:"], [data-do^="toggle:"], [data-do^="find:"]').count(), 0)
    await loc('.owned [data-do^="trade:"]').click()
    await page.waitForURL(roomUrl)
    assert.deepEqual(requested, [])
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    healthy()
  } finally {
    await browser.close()
  }
})

test('Little Again city, ZIP, device and nationwide searches filter locally', async () => {
  for (const [n, area] of ['Boston, MA', 'Cambridge, MA', 'Seattle, WA'].entries()) {
    const owner = await register('area_parent_' + n, area)
    await list(owner, { ...newItem, title: 'Train set ' + n }, 100 + n)
  }
  const browser = await openBrowser()
  try {
    const { ctx, page, loc, fill, calls } = await visitor(browser, 1280)
    await page.goto(familySite)
    const search = loc('.search input')
    const picker = loc('main .catalogbar + [role=search] #location')
    await loc('header aside [data-do=consent]').waitFor()
    await picker.waitFor()
    assert.equal(await loc('#location').count(), 1)
    const checkInline = async () => {
      const field = await search.boundingBox()
      const button = await picker.boundingBox()
      assert(field.width > 90 && field.x + field.width <= button.x + 1)
      assert(Math.abs(field.y + field.height / 2 - button.y - button.height / 2) < 2)
      assert.equal(await search.inputValue(), 'Train set')
    }
    await search.fill('Train set')
    await checkInline()
    await search.press('Tab')
    assert(await picker.evaluate((el) => el === document.activeElement))
    const cards = loc('.card')
    assert.equal(await cards.count(), 3)
    const count = calls.length
    const nearby = async (area, radius) => {
      await loc('#location').click()
      await fill('area', area)
      await fill('radius', String(radius))
      await loc('#region .solid').click()
    }
    await nearby('Boston, MA', 10)
    await checkInline()
    assert.match(await picker.textContent(), /Boston, MA · 10 mi/)
    assert.equal(await cards.count(), 2)
    assert.match(await cards.first().innerText(), /Boston, MA.*0\.0 mi/)
    await nearby('02108', 3)
    assert.equal(await cards.count(), 1)
    assert.match(await cards.first().innerText(), /Boston, MA/)
    await nearby('02108', 1)
    assert.equal(await cards.count(), 0)
    await loc('#widen').click()
    assert.equal(await cards.count(), 3)
    assert.equal(await search.inputValue(), 'Train set')
    await page.setViewportSize({ width: 375, height: 780 })
    await checkInline()
    await nearby('Invalid Place, MA', 10)
    assert(await loc('#region [name=area]:invalid').isVisible())
    await fill('area', 'Cambr')
    assert(await loc('#towns option[value="Cambridge, MA"]').count())
    await ctx.grantPermissions(['geolocation'], { origin: familySite })
    await ctx.setGeolocation({ latitude: 47.608, longitude: -122.384 })
    await loc('#locate').click()
    await loc('#geo-status').filter({ hasText: 'Using your device' }).waitFor()
    await loc('#region .solid').click()
    assert.equal(await cards.count(), 1)
    await checkInline()
    assert.match(await cards.first().innerText(), /Seattle, WA/)
    await loc('#location').click()
    await loc('#nationwide').click()
    assert.equal(await cards.count(), 3)
    assert.equal(calls.length, count)
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    healthy()
  } finally {
    await browser.close()
  }
})

test('Examples stay in How it works on both origins and never create offers', async () => {
  const a = await register('guide_clothes', 'Boston, MA', true)
  const b = await register('guide_toys', 'Cambridge, MA', true)
  for (const owner of [a, b])
    await save(owner, (p) => (p.agent = { ...defaultsForAgent(), cash: true, cap: 40 }))
  for (const [title, value, want] of [
    ['Baby clothes · spring bundle', 20, 'Alphabet blocks'],
    ['Cotton basics · 6–9 months', 25, 'Wooden toys'],
  ]) {
    await list(a, { ...newItem, site: undefined, title, kind: 'Clothes', value, floor: 15, want }, 100)
  }
  for (const [title, value, want] of [
    ['Alphabet blocks', 25, 'Baby clothes'],
    ['Wooden toys · building blocks', 40, 'Cotton basics'],
  ]) {
    await list(b, { ...newItem, title, value, floor: 20, want }, 102)
  }
  const browser = await openBrowser()
  try {
    for (const little of [false, true]) {
      const { page, click, loc, calls, model, ctx, go } = await visitor(browser, little ? 375 : 1220)
      const target = little ? sites.barterbot : sites.littleagain
      const catalog = (await api(null, 'browse', { site: target.name })).market
      const contacted = []
      await page.route(target.origin + '/**', async (route) => {
        const path = new URL(route.request().url()).pathname
        contacted.push(path)
        const json =
          path === '/api/family'
            ? { site: target.name, protocol: 'family-swap/1', items: catalog }
            : JSON.parse(read((little ? '../../public' : '../../little') + path))
        return route.fulfill({ json, headers: { 'access-control-allow-origin': '*' } })
      })
      if (little) {
        await page.route(familySite + '/*.json', (route) =>
          route.fulfill({ json: JSON.parse(read('../../little' + new URL(route.request().url()).pathname)) }),
        )
        await page.goto(familySite)
        const hide = page.getByRole('checkbox', { name: 'Hide demo listings' })
        const demos = loc('.card small').filter({ hasText: 'Demo' })
        await hide.waitFor()
        const all = await loc('.card').count()
        const fictional = await demos.count()
        assert(fictional > 0)
        assert.doesNotMatch(
          await loc('body').innerText(),
          /Listings marked Demo|See how agents trade across both sites/,
        )
        await hide.check()
        assert.equal(await loc('.card').count(), all - fictional)
        assert.equal(await loc('#total').innerText(), String(all - fictional))
        await page.reload()
        await hide.waitFor()
        assert(await hide.isChecked())
        assert.equal(await demos.count(), 0)
        await loc('.search input').fill('Wooden toys · building blocks')
        await loc('#show-demos').click()
        assert.equal(await demos.count(), 1)
        assert.equal(await loc('.search input').inputValue(), 'Wooden toys · building blocks')
        assert(!(await hide.isChecked()))
        await loc('.search input').fill('')
        await loc('.card').filter({ hasText: 'Demo' }).filter({ hasText: 'Alphabet blocks' }).first().click()
        assert.match(await loc('dialog').innerText(), /Demo listing/)
        assert.equal(await loc('dialog [data-do=consent], #negotiate').count(), 0)
        await click('close')
        await hide.check()
        await click('about')
      } else {
        await go()
        assert.doesNotMatch(
          await loc('body').innerText(),
          /Listings marked Demo|See how agents trade across both sites/,
        )
        assert.equal(await loc('[data-do=example], a[href*="#how-"]').count(), 0)
        await click('how')
        await loc('a[href="./family.html#how-alphabet"]').click()
        await loc('[data-do="practice:alphabet"]').waitFor()
        await click('close')
      }
      await loc('.swap-guide').waitFor()
      const steps = loc('.swap-guide ol li')
      assert.equal(await steps.count(), 4)
      assert.equal(
        await steps.nth(2).locator('p').innerText(),
        'Review the terms before sending an offer. Once both people agree, arrange pickup.',
      )
      assert.match(await steps.last().innerText(), /find swaps and negotiate while you’re signed out/)
      assert.equal(await loc('.swap-guide article').count(), 2)
      if (process.env.BB_SNAPSHOTS)
        await page.screenshot({
          path: process.env.BB_SNAPSHOTS + '/guide-' + (little ? 'la' : 'bb') + '.png',
          fullPage: true,
        })
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert.deepEqual(contacted, [])
      for (const id of ['alphabet', 'cotton']) {
        await click('example:' + id)
        const voice = id === 'cotton' ? 'Collaborative' : little ? 'Direct' : 'Friendly'
        await loc('input[name=sampleVoice][value="' + voice + '"]').check()
        await click('practice:' + id)
        await loc('#result:not(:empty),#error:not(:empty)').waitFor()
        assert.equal(await loc('#error').innerText(), '')
        assert((await loc('.real-rounds summary').innerText()).includes(voice))
        await loc('.real-rounds summary').click()
        assert((await loc('.real-rounds li').count()) >= 2)
        await loc('.exchange-proof .activity summary').click()
        assert.match(await loc('.exchange-proof .activity').innerText(), /0 model requests/)
        await loc('.field-record summary').click()
        assert.match(await loc('.field-record').innerText(), /standard wording/)
        await page.setViewportSize({ width: 320, height: 800 })
        assert(await loc('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
        if (process.env.BB_SNAPSHOTS)
          await loc('.real-rounds').screenshot({
            path: process.env.BB_SNAPSHOTS + '/proof-' + little + '-' + id + '.png',
          })
        await page.setViewportSize({ width: little ? 375 : 1220, height: 880 })
        await loc('.real-rounds summary').click()
        await loc('.exchange-proof .activity summary').click()
        await loc('.field-record summary').click()
        await loc('dialog').evaluate((el) => (el.scrollTop = 0))
        if (id === 'cotton') {
          const failed = await loc('#result').innerText()
          assert.match(failed, /Your agent walked away/)
          assert.match(failed, /No offer was sent/)
          assert.deepEqual(await loc('.pickup-rounds dd').allTextContents(), [
            'Saturday morning',
            'Sunday afternoon',
          ])
          assert.equal(await loc('[data-do=send], .swap-pickup').count(), 0)
          assert(await loc('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
          const visits = contacted.filter((path) => path === '/api/family').length
          await click('retry:cotton')
          await loc('.swap-pickup,#error:not(:empty)').waitFor()
          assert.equal(await loc('#error').innerText(), '')
          assert(contacted.filter((path) => path === '/api/family').length > visits)
        }
        const result = await loc('#result').innerText()
        assert.doesNotMatch(result, /Shortlist|Discovery|Route check|keyword|Guest preview|Agent activity/i)
        assert.match(result, /both owners must approve/)
        assert.match(result, /No offer was sent/)
        const cash = id === 'alphabet' ? 5 : 15
        const sides = loc('.swap-sides section')
        assert.equal(await sides.count(), 2)
        const left = await sides.first().innerText()
        const right = await sides.last().innerText()
        assert.match(left, /You give/)
        assert.match(right, /You get/)
        assert.match(little ? left : right, id === 'alphabet' ? /Alphabet blocks/ : /Wooden toys/)
        assert.match(little ? right : left, id === 'alphabet' ? /Baby clothes/ : /Cotton basics/)
        assert(
          (little ? left : right).includes(id === 'alphabet' ? '$25 on Little Again' : '$40 on Little Again'),
        )
        assert((little ? right : left).includes(id === 'alphabet' ? '$20 on BarterBot' : '$25 on BarterBot'))
        assert.equal(
          await loc('.swap-pickup strong').innerText(),
          (little ? 'You receive $' : 'You add $') + cash + ' in cash',
        )
        assert.equal(
          await loc('.swap-pickup span').innerText(),
          'Proposed pickup · ' + (id === 'cotton' ? 'Sunday afternoon' : 'Saturday morning'),
        )
        assert.equal(await loc('dialog').evaluate((el) => el.scrollTop), 0)
        assert(await loc('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
        assert.equal(await loc('[data-do=send]').count(), 0)
        assert.equal(model.length, 0)
        assert(!calls.some((x) => ['checkTrade', 'create', 'save', 'saveHistory', 'rank'].includes(x.action)))
        await click('close')
      }
      assert(contacted.includes('/api/family'))
      await click('back')
      await click('consent')
      assert.doesNotMatch(await loc('dialog').innerText(), /example|preview/i)
      await click('connect')
      if (little) {
        const hide = loc('input[name=hideDemo]')
        await loc('[data-do=disconnect]').waitFor()
        assert(await hide.isChecked())
        assert.equal(await loc('.card small').count(), 0)
        await hide.uncheck()
      }
      await loc('.card')
        .filter({ hasText: 'Demo' })
        .filter({ hasText: little ? 'spring bundle' : 'Alphabet blocks' })
        .first()
        .click()
      assert.equal(await loc('#negotiate,[data-do^="example:"]').count(), 0)
      assert.match(await loc('dialog').innerText(), /Demo listing/)
      healthy()
      await ctx.close()
    }
  } finally {
    await browser.close()
  }
})

test('Signed-in searches share the last radius across sites and start from home, with no GPS or agent changes', async () => {
  const member = await register('radius_parent', 'Boston, MA')
  const browser = await openBrowser()
  try {
    const c = await visitor(browser, 1280)
    const { page, loc, click, fill, submit } = c
    await c.login(member)
    const label = loc('#search .location')
    assert.match(await label.textContent(), /Boston, MA · 25 mi/)
    await click('location')
    await fill('area', 'Seattle, WA')
    await fill('radius', '12')
    await submit()
    await loc('dialog').waitFor({ state: 'hidden' })
    assert.match(await label.textContent(), /Seattle, WA · 12 mi/)
    await page.reload()
    await c.ready()
    assert.match(await label.textContent(), /Boston, MA · 12 mi/)
    await page.setViewportSize({ width: 375, height: 780 })
    await page.goto(familySite + '/#login')
    await fill('handle', member.handle)
    await fill('password', member.password)
    await loc('#login button.solid').click()
    await loc('header [data-do=account]').waitFor()
    const picker = loc('#location')
    assert.equal(await picker.textContent(), 'Boston, MA · 12 mi')
    await picker.click()
    await fill('area', '02108')
    await fill('radius', '7')
    await loc('#region .solid').click()
    await loc('dialog').waitFor({ state: 'hidden' })
    assert.equal(await picker.textContent(), '02108 · 7 mi')
    await picker.click()
    await loc('#nationwide').click()
    assert.equal(await picker.textContent(), 'Nationwide')
    await page.reload()
    await picker.waitFor()
    assert.equal(await picker.textContent(), 'Boston, MA · 7 mi')
    await click('account')
    await click('logout')
    await loc('header [data-do=login]').waitFor()
    assert.equal(await picker.textContent(), 'Nationwide')
    await c.go()
    assert.match(await label.textContent(), /Boston, MA · 7 mi/)
    const { profile, revision } = (await member.call('browse')).account
    assert.equal(profile.area, 'Boston, MA')
    assert.equal(profile.radius, 25)
    assert.equal(profile.searchRadius, 7)
    await member.call('save', { revision, profile: { ...profile, searchRadius: 501 } }, 400)
    await click('account')
    await click('profile')
    await fill('area', 'Cambridge, MA')
    await submit()
    await loc('#profile').waitFor({ state: 'hidden' })
    assert.match(await label.textContent(), /Cambridge, MA · 7 mi/)
    healthy()
  } finally {
    await browser.close()
  }
})

test('Each owner dashboard manages its own listings, including photos and hidden items', async () => {
  const user = await register('owner_both', 'Boston, MA')
  const desk = await list(user, { title: 'Elm writing desk' })
  const toy = await list(user, { ...newItem, size: '3+ years', title: 'Wooden alphabet blocks' }, 102)
  const clothing = await list(
    user,
    { ...newItem, size: '6 months', title: 'Baby clothes for spring', kind: 'Clothes', hidden: true },
    100,
  )
  const browser = await openBrowser()
  try {
    const { login, click, page, loc, fill } = await visitor(browser, 1280)
    await login(user)
    assert.equal(await loc('[data-do="view:' + toy.id + '"]').count(), 0)
    await click('mine')
    await loc('[data-do="edit:' + desk.id + '"]').waitFor()
    assert.equal(await loc('[data-do="edit:' + toy.id + '"]').count(), 0)
    assert.equal(await loc('.other-shop').getAttribute('href'), sites.littleagain.origin + '/#mine')
    await page.goto(familySite + '/#mine')
    await fill('handle', user.handle)
    await fill('password', user.password)
    await loc('#login .solid').click()
    await loc('.ownership').waitFor()
    assert.equal(await loc('.owned').count(), 2)
    assert.equal(await loc('[data-do="edit:' + desk.id + '"]').count(), 0)
    for (const width of [1280, 1151, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 850 })
      await page.evaluate(() => document.fonts.ready)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      if (process.env.BB_SNAPSHOTS && [1280, 390].includes(width))
        await page.screenshot({
          path: process.env.BB_SNAPSHOTS + '/listings-' + width + '.png',
          fullPage: true,
        })
    }
    await click('edit:' + clothing.id)
    await fill('title', 'Two spring outfits')
    await loc('[name=image]').setInputFiles(new URL('../../public/photos/101.jpg', import.meta.url).pathname)
    await loc('#photo-strip div:nth-child(2)').waitFor()
    await loc('[data-remove="0"]').click()
    await loc('#post .solid').click()
    await loc('dialog').waitFor({ state: 'hidden' })
    await click('back')
    await loc('.search').waitFor()
    await click('mine')
    await loc('.ownership').waitFor()
    await click('inspect:' + clothing.id)
    assert.match(await loc('dialog').innerText(), /Two spring outfits/)
    const profile = (await user.call('browse')).account.profile
    const updated = profile.mine.find((p) => p.id === clothing.id)
    assert(updated.hidden)
    assert.equal(updated.photos.length, 1)
    assert.notEqual(updated.photos[0], clothing.photos[0])
    assert.equal(updated.site, 'littleagain')
    assert.equal(profile.mine.find((p) => p.id === desk.id).title, desk.title)
    healthy()
  } finally {
    await browser.close()
  }
})
