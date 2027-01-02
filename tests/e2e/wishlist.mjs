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

test('Private wishlist alerts, alternatives and suitable offers follow the owner across both sites', async () => {
  const user = await register('wishlist_reader', 'Boston, MA'),
    peer = await register('wishlist_poster', 'Boston, MA')
  const browser = await openBrowser()
  try {
    const c = await visitor(browser, 375)
    await enterShop(c, user, 'agent')
    await c.click('wish-board')
    await c.click('wish-edit:-1')
    await c.fill('term', 'Rain boots')
    await c.fill('brand', 'Acorn')
    await c.fill('size', '7')
    await c.select('condition', 'Good')
    await c.fill('alternatives', 'Sneakers, Trainers')
    await c.loc('#wish-entry [name=watch]').check()
    await c.loc('#wish-entry .setup-start').click()
    await c.loc('.wish-group').waitFor()
    const profile = (await user.call('browse')).account.profile
    assert.equal(profile.mine.length, 0)
    assert.equal(profile.agent.wishDetails[0].brand, 'Acorn')
    assert(!profile.agent.away)
    const fields = {
      ...newItem,
      kind: 'Clothes',
      want: 'Puzzles',
      title: 'Blue sneakers',
      condition: 'Excellent',
      brand: 'Acorn',
      size: '7',
    }
    const match = await list(peer, fields, 102)
    await list(peer, { ...fields, title: 'Trainers', size: '17' }, 102)
    await list(peer, { ...fields, title: 'Rain boots', condition: 'Fair' }, 102)
    const desk = await list(peer, { ...fields, title: 'Rain boots', site: undefined }, 102)
    const check = async () => await user.call('activity', { wishlist: true })
    assert.deepEqual((await check()).map((r) => r.key).sort(), [desk.id, match.id].sort())
    assert.equal((await peer.call('activity', { wishlist: true })).length, 0)
    assert.doesNotMatch(
      JSON.stringify((await peer.call('browse')).market),
      /wishDetails|alternatives|wishlist/,
    )
    await list(user, { ...newItem, title: 'Puzzles', want: 'Open to offers' }, 101)
    const b = await visitor(browser, 1240)
    await b.login(user)
    await b.click('notices')
    await b.click('wish-board:' + match.id)
    await b.loc('.wish-result').first().waitFor()
    assert.equal(await b.loc('.wish-result').count(), 2)
    assert.match(await b.loc('.wish-board').innerText(), /Consider offering Puzzles/)
    assert.match(await b.loc('.wish-result').first().innerText(), /Little Again/)
    if (process.env.BB_SNAPSHOTS) await b.page.screenshot({ path: process.env.BB_SNAPSHOTS + '/bb-wish.png' })
    await b.loc('dialog:not([inert])').waitFor()
    assert.deepEqual(
      (await check()).map((r) => r.key),
      [desk.id],
    )
    await c.page.reload()
    await c.click('notices')
    await c.click('wish-board:' + desk.id)
    await c.loc('.wish-result').first().waitFor()
    assert.match(await c.loc('.wish-result').first().innerText(), /BarterBot/)
    assert(
      await c.page.evaluate(
        () => document.querySelector('dialog').scrollWidth <= document.querySelector('dialog').clientWidth,
      ),
    )
    if (process.env.BB_SNAPSHOTS) await c.page.screenshot({ path: process.env.BB_SNAPSHOTS + '/la-wish.png' })
    await c.click('wish-edit:0')
    await c.fill('size', '17')
    await c.loc('#wish-entry .setup-start').click()
    await c.loc('.wish-result').filter({ hasText: 'Trainers' }).waitFor()
    assert.equal(await c.loc('.wish-result').count(), 1)
    await c.click('wish-toggle')
    await c.loc('button[data-do=wish-toggle]').filter({ hasText: 'Turn alerts on' }).waitFor()
    assert(!(await user.call('browse')).account.profile.agent.watch)
    await b.loc('.wish-result a').filter({ hasText: 'Rain boots' }).click()
    await b.loc('dialog .info').filter({ hasText: 'Rain boots' }).waitFor()
    await c.loc('.wish-result a').first().click()
    await c.loc('#dialog-title').filter({ hasText: 'Trainers' }).waitFor()
    await c.click('close')
    await c.click('account')
    await c.loc('.account-links').waitFor()
    assert.equal(b.model.length + c.model.length, 0)
    healthy()
  } finally {
    await browser.close()
  }
})
