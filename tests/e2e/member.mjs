import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { SQL, api, register, list, read } from './database.mjs'
import { openBrowser, visitor, healthy, familySite } from './browser.mjs'

after(() => SQL.close())
const family = 'littleagain'
const newItem = {
  cat: 'Baby & kids',
  kind: 'Toys',
  title: 'Wooden toys',
  want: 'Cotton basics',
  value: 40,
  floor: 30,
  site: family,
}

async function enterShop(c, user, route) {
  await c.page.goto(familySite + '/#' + route)
  await c.fill('handle', user.handle)
  await c.fill('password', user.password)
  await c.loc('#login button.solid').click()
  await c.loc('header [data-do=account]').waitFor()
}

test('Little Again shares agent settings, opt-ins, watch and private limits with BarterBot', async () => {
  const user = await register('kit_agent', 'Boston, MA')
  const listing = await list(user, { ...newItem, size: '3 years' }, 102)
  const browser = await openBrowser()
  try {
    const c = await visitor(browser, 390)
    const { loc, click, fill, select, page } = c
    await enterShop(c, user, 'agent')
    await click('preferences')
    await select('voice', 'Direct')
    await fill('agentName', 'Scout')
    await select('style', 'Flexible')
    await select('priority', 'Closest')
    await select('hours', 'Sunday afternoon')
    await fill('radius', '18')
    await fill('wishlist', 'Board books, balance bike')
    for (const field of [
      'watch',
      'preferRated',
      'away',
      'awayPartner',
      'askDetails',
      'receiveDetails',
      'cash',
      'awayCash',
    ])
      await loc('#preferences [name=' + field + ']').check()
    await fill('cap', '12')
    await loc('#preferences button.solid').click()
    await loc('dialog').waitFor({ state: 'hidden' })
    await page.reload()
    await loc('.agent-layout').waitFor()
    const p = (await user.call('browse')).account.profile
    assert(
      p.agent.watch &&
        p.agent.away &&
        p.agent.cash &&
        p.agent.awayCash &&
        p.agent.askDetails &&
        p.agent.receiveDetails &&
        p.agent.awayPartner &&
        p.agent.awayLittle &&
        p.agent.awayBarter === false &&
        p.agent.preferRated,
    )
    assert.deepEqual(p.agent.wishlist, ['Board books', 'balance bike'])
    assert.equal(p.agent.style, 'Flexible')
    assert.equal(p.agent.name, 'Scout')
    assert.equal(p.agent.cap, 12)
    assert.equal(p.radius, 18)
    assert.equal(p.hours, 'Sunday afternoon')
    assert.equal(p.priority, 'Closest')
    assert.equal(p.mine[0].floor, listing.floor)
    await click('minimums')
    await loc('#minimums input').fill('22')
    await loc('#minimums button.solid').click()
    await loc('dialog').waitFor({ state: 'hidden' })
    assert.equal((await user.call('browse')).account.profile.mine[0].floor, 22)
    for (const width of [1280, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 830 })
      await page.evaluate(() => document.fonts.ready)
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      if (process.env.BB_SNAPSHOTS && [1280, 390].includes(width))
        await page.screenshot({ path: process.env.BB_SNAPSHOTS + '/agent-' + width + '.png', fullPage: true })
      assert.equal(await loc('header').count(), 1)
      assert.equal(await loc('.member-nav').count(), 1)
      if (width === 390 && process.env.BB_SNAPSHOTS) {
        await loc('.agent-layout [data-do=minimums]').scrollIntoViewIfNeeded()
        await page.screenshot({ path: process.env.BB_SNAPSHOTS + '/agent-scrolled.png' })
      }
    }
    await click('preferences')
    await loc('[name=away]').uncheck()
    await loc('[name=cash]').uncheck()
    await loc('#preferences button.solid').click()
    await loc('dialog').waitFor({ state: 'hidden' })
    const { agent } = (await user.call('browse')).account.profile
    assert(
      !agent.askDetails &&
        !agent.receiveDetails &&
        !agent.away &&
        !agent.awayPartner &&
        !agent.cash &&
        !agent.awayCash,
    )
    await c.login(user)
    await click('agent')
    await click('agent-settings')
    assert.equal(await loc('#agent-prefs [name=voice]').inputValue(), 'Direct')
    assert.equal(await loc('#agent-prefs [name=agentName]').inputValue(), 'Scout')
    assert.equal(await loc('#agent-prefs [name=radius]').inputValue(), '18')
    healthy()
  } finally {
    await browser.close()
  }
})

test('Little Again questions work without an offer, reuse the room and reach BarterBot Messages', async () => {
  const owner = await register('question_parent', 'Boston, MA')
  const buyer = await register('question_guest', 'Boston, MA')
  const toy = await list(owner, { ...newItem, size: '3 years', title: 'Blue wagon' }, 102)
  const browser = await openBrowser()
  try {
    const c = await visitor(browser, 390)
    const { page, loc, click } = c
    await enterShop(c, buyer, 'inbox')
    await click('back')
    await click('item:' + toy.id)
    await click('question:' + toy.id)
    await page.waitForURL('**/room.html#*')
    const url = page.url()
    await loc('#role:not(:empty)').waitFor()
    await loc('#text').fill('Does the handle fold?')
    await loc('#send button').click()
    await loc('.bubble').waitFor()
    const [thread] = await owner.call('inbox')
    assert.equal(thread.status, 'Conversation')
    assert.equal(thread.window, null)
    assert(thread.unread)
    assert((await api(null, 'browse', { site: family })).market.some((p) => p.id === toy.id))
    await page.goto(familySite + '/#inbox')
    await loc('.feed .activity-row').waitFor()
    assert.match(await loc('.feed').innerText(), /Blue wagon/)
    await click('trades')
    await loc('.member-page h1').filter({ hasText: 'My trades' }).waitFor()
    assert.equal(await loc('.feed .activity-row').count(), 0)
    await click('back')
    await click('item:' + toy.id)
    await click('question:' + toy.id)
    await page.waitForURL(url)
    assert.equal((await buyer.call('inbox')).length, 1)
    const b = await visitor(browser, 1280)
    await b.login(owner)
    await b.click('inbox')
    await b.click('room:' + thread.key)
    await b.loc('.bubble').filter({ hasText: 'Does the handle fold?' }).waitFor()
    await b.loc('#text').fill('Yes, it folds flat.')
    await b.loc('#send button').click()
    await b.loc('.bubble').filter({ hasText: 'Yes, it folds flat.' }).waitFor()
    await page.goto(familySite + '/#inbox')
    await loc('.shop-bell b').filter({ hasText: '1' }).waitFor()
    await click('notices')
    await loc('dialog .activity-row').filter({ hasText: 'Blue wagon' }).click()
    await loc('.bubble').filter({ hasText: 'Yes, it folds flat.' }).waitFor()
    assert.equal(c.model.length, 0)
    await buyer.call('create', { ids: [toy.id], cash: 5 }, 400)
    await owner.call('create', { ids: [toy.id] }, 403)
    healthy()
  } finally {
    await browser.close()
  }
})

test('A live Little Again proposal opens on BarterBot and can be declined privately with reversible feedback', async () => {
  const owner = await register('family_giver', 'Boston, MA')
  const peerUser = await register('family_receiver', 'Boston, MA')
  const toy = await list(
    owner,
    { ...newItem, title: 'Maple blocks', size: '2 years', want: 'First books' },
    102,
  )
  const books = await list(
    peerUser,
    { ...newItem, title: 'First books', kind: 'Books', size: '1 year', want: 'Maple blocks' },
    100,
  )
  const browser = await openBrowser()
  try {
    const c = await visitor(browser, 390)
    const { page, click, loc } = c
    await page.route(familySite + '/**', async (route) => {
      const path = new URL(route.request().url()).pathname
      if (
        ![
          '/littleagain.network.json',
          '/agent-manifest.json',
          '/links.json',
          '/members/links.json',
          '/members/agent-manifest.json',
          '/members/neighbor.network.json',
        ].includes(path)
      )
        return route.fallback()
      return route.fulfill({ body: read('../../little' + path), contentType: 'application/json' })
    })
    await enterShop(c, owner, 'mine')
    await click('find:' + toy.id)
    await click('match:' + toy.id + ':' + books.id)
    await loc('#negotiate button').click()
    await loc('#result:not(:empty),#error:not(:empty)').waitFor()
    assert.equal(await loc('#error').innerText(), '')
    const [entry] = (await owner.call('history')).sessions
    assert(entry.agreed && entry.status === 'Review' && entry.log.length > 0)
    assert(entry.snapshot.every((item) => !('floor' in item)))
    assert.equal((await peerUser.call('history')).sessions.length, 0)
    const b = await visitor(browser, 1250)
    await b.login(owner)
    await b.click('talk')
    await b.click('session:' + entry.key)
    await b.loc('[data-do="accept:' + entry.key + '"]').waitFor()
    await click('close')
    await click('negotiations')
    await click('draft:' + entry.key)
    await click('dismiss:' + entry.key)
    await loc('#teach-agent [name=skip]').check()
    await loc('#teach-agent .primary').click()
    await loc('dialog').waitFor({ state: 'hidden' })
    assert.equal((await owner.call('history')).sessions[0].status, 'Declined')
    assert.equal((await peerUser.call('inbox')).length, 0)
    await click('agent')
    await loc('[data-do="forget:0"]').waitFor()
    assert.match(await loc('.agent-layout').innerText(), /First books/)
    await click('forget:0')
    await loc('[data-do="forget:0"]').waitFor({ state: 'hidden' })
    assert.equal((await owner.call('browse')).account.profile.agent.memory, undefined)
    healthy()
  } finally {
    await browser.close()
  }
})

test('Little Again account changes, one-time recovery and deletion apply across sites', async () => {
  const user = await register('profile_parent', 'Boston, MA')
  const browser = await openBrowser()
  try {
    const c = await visitor(browser, 390)
    const { page, loc, click, fill } = c
    await enterShop(c, user, 'mine')
    await click('account')
    if (process.env.BB_SNAPSHOTS)
      await page.screenshot({ path: process.env.BB_SNAPSHOTS + '/account-390.png' })
    await click('edit-profile')
    await fill('name', 'Robin S.')
    await fill('area', 'Cambridge, MA')
    await fill('bio', 'Weekend pickups work well.')
    await fill('url', 'https://example.com/work')
    await loc('#edit-profile .solid').click()
    await loc('dialog').waitFor({ state: 'hidden' })
    const p = (await user.call('browse')).account.profile
    assert.equal(p.area, 'Cambridge, MA')
    assert.equal(p.name, 'Robin S.')
    assert.equal(p.url, 'https://example.com/work')
    await click('account')
    await click('my-ratings')
    await loc('.reputation').waitFor()
    await click('close')
    await click('account')
    await click('security')
    await fill('current', user.password)
    await loc('#recoveryCode .solid').click()
    const code = await loc('.secret').innerText()
    await click('close')
    await click('account')
    await click('logout')
    await click('login')
    await click('recover')
    await fill('handle', user.handle)
    await fill('code', code)
    const password = 'reset-' + crypto.randomUUID()
    await fill('password', password)
    await loc('#recover .solid').click()
    await loc('#login').waitFor()
    await fill('handle', user.handle)
    await fill('password', password)
    await loc('#login .solid').click()
    await click('account')
    await click('security')
    await click('delete-account')
    await fill('current', password)
    await fill('handle', user.handle)
    await fill('confirm', 'DELETE')
    await loc('#deleteAccount .solid').click()
    await loc('header [data-do=login]').waitFor()
    healthy()
  } finally {
    await browser.close()
  }
})

test('Little Again bookmarks follow the account across browsers and stay separate from guest saves', async () => {
  const user = await register('bookmark_mom', 'Boston, MA')
  const owner = await register('bookmark_owner', 'Boston, MA')
  const p = await list(owner, { ...newItem, size: '3 years', title: 'Rolling truck' }, 102)
  const browser = await openBrowser()
  try {
    const c = await visitor(browser, 390)
    const other = await visitor(browser, 1280)
    const selector = '[data-save="' + p.id + '"]'
    await enterShop(c, user, 'mine')
    await c.click('back')
    await c.loc(selector).click()
    await c.loc(selector + '[aria-pressed=true]').waitFor()
    assert((await user.call('browse')).account.profile.wishes.includes(p.id))
    await enterShop(other, user, 'mine')
    await other.click('back')
    await other.loc('#saved').click()
    await other.loc(selector + '[aria-pressed=true]').click()
    await other.loc(selector).waitFor({ state: 'hidden' })
    await c.page.reload()
    await c.loc(selector + '[aria-pressed=false]').waitFor()
    await c.click('account')
    await c.click('logout')
    await c.loc('header [data-do=login]').waitFor()
    await c.loc(selector).click()
    await c.loc(selector + '[aria-pressed=true]').waitFor()
    await enterShop(c, user, 'agent')
    await c.click('back')
    await c.loc(selector + '[aria-pressed=false]').waitFor()
    await c.loc('#saved').click()
    await c.loc('#saved-note button').click()
    await c.loc(selector + '[aria-pressed=true]').waitFor()
    healthy()
  } finally {
    await browser.close()
  }
})
