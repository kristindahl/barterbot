import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { register, list, SQL, save, api, run, away } from './database.mjs'
import { visitor, openBrowser, healthy, familySite, asset } from './browser.mjs'
import { duplicate, warning } from '../../public/safety.js'
import { hasContact } from '../../public/matching.js'

after(() => SQL.close())
const kid = {
  site: 'littleagain',
  cat: 'Baby & kids',
  kind: 'Toys',
  title: 'Maple play kitchen',
  want: 'Blocks',
}
test('Duplicate and scam warnings are scoped, contact text rejected and reciprocal blocks are private', async () => {
  const a = await register('safe_owner'),
    b = await register('safe_peer'),
    c = await register('safe_other')
  const p = await list(a, kid, 101),
    q = await list(b, { ...kid, title: 'Blocks', want: p.title }, 102)
  await list(a)
  const other = await list(b)
  const visible = { ...q, owner: b.id }
  assert(duplicate(visible, [{ ...visible, id: 'another' }]))
  assert(!duplicate(visible, [{ ...visible, id: 'another', owner: a.id }]))
  assert(!duplicate(visible, [{ ...visible, id: 'another', hidden: true }]))
  assert(warning({ ...visible, desc: 'Please pay a deposit.' }, []).includes('Check before'))
  assert(hasContact({ title: '(617) 555-0134' }))
  assert(!hasContact({ desc: 'Size 7. Pickup at 10.' }))
  const { profile, revision } = (await a.call('browse')).account
  const bad = structuredClone(profile)
  bad.mine[0].want = 'write to owner@example.org'
  await a.call('save', { profile: bad, revision }, 400)
  const entries = [a, b].map((m, i) => ({
    p: i ? q : p,
    m: { id: m.id, profile: { agent: { away: true, awayLittle: true, awayPartner: true } } },
  }))
  assert(away.sameSitePair(entries))
  entries[1].m.profile.blocked = [a.id]
  assert(!away.sameSitePair(entries))
  assert(!away.partnerPair([{ ...entries[0], p: { ...p, site: undefined } }, entries[1]]))
  const { id: token } = await a.call('create', { ids: [other.id] })
  await a.call('block', { owner: a.id }, 400)
  await c.call('block', { token, subject: 0 }, 403)
  await a.call('block', { token, subject: 1 })
  await save(a, (p) => {
    p.blocked = []
  })
  assert.deepEqual(await a.call('blocks'), [{ owner: b.id, handle: b.handle }])
  assert.deepEqual(await b.call('blocks'), [])
  for (const site of ['barterbot', 'littleagain']) {
    for (const [first, second] of [
      [a, b],
      [b, a],
    ])
      assert(!(await first.call('browse', { site })).market.some((p) => p.owner === second.id))
    assert((await api(null, 'browse', { site })).market.some((p) => p.owner === a.id && !('blocked' in p)))
  }
  for (const [first, ids] of [
    [a, [p.id, q.id]],
    [b, [q.id, p.id]],
  ]) {
    const { room } = await first.call('read', { token })
    assert(room.contactClosed)
    await first.call('message', { token, version: room.version, text: 'No' }, 403)
    await first.call('create', { ids }, 403)
    await first.call('checkTrade', { ids }, 403)
    await first.call('create', { ids: ids.slice(1) }, 403)
  }
  await b.call('unblock', { owner: a.id })
  assert((await b.call('read', { token })).room.contactClosed)
  await a.call('reportRoom', { token, subject: 1, reason: 'Safety', details: 'Test' })
  await a.call('unblock', { owner: b.id })
  const after = (await b.call('read', { token })).room
  assert(!after.contactClosed)
  await b.call('message', { token, version: after.version, text: 'Available?' })
})

test('Blocking prevents approval and preserves the ability to withdraw an offer', async () => {
  const a = await register('blocked_buyer'),
    b = await register('blocked_seller')
  const p = await list(b, { price: 180, mode: 'Cash only', floor: 0 })
  const { id: token } = await a.call('create', {
    ids: [p.id],
    cash: 165,
    ask: p.price,
    title: p.title,
    area: (await b.call('browse')).account.profile.area,
    description: p.desc,
    method: p.method,
  })
  await a.call('block', { owner: b.id })
  const { room } = await b.call('read', { token })
  assert(room.contactClosed)
  await b.call('approve', { token, version: room.version }, 403)
  assert.equal((await a.call('withdraw', { token, version: room.version })).room.status, 'Cancelled')
})

async function fits(c, label) {
  for (const width of [320, 390, 768]) {
    await c.page.setViewportSize({ width, height: 800 })
    const overflow = await c.page.evaluate(async () => {
      await document.fonts.ready
      return [document.documentElement, ...document.querySelectorAll('dialog[open]')].map(
        (el) => el.scrollWidth - el.clientWidth,
      )
    })
    assert(
      overflow.every((n) => n <= 1),
      label + ' at ' + width + 'px overflow ' + overflow,
    )
    if (process.env.BB_SNAPSHOTS && width === 320)
      await c.page.screenshot({ path: process.env.BB_SNAPSHOTS + '/' + label + '.png' })
  }
  await c.page.setViewportSize({ width: 390, height: 820 })
}
test('Mobile report, block, unblock, listing upload and private room on both sites', async () => {
  const owner = await register('contact_owner'),
    peer = await register('contact_peer')
  const p = await list(peer, { ...kid, desc: 'Pay upfront to reserve.' }, 102)
  const b = await list(peer)
  const { id: token } = await owner.call('create', { ids: [b.id] })
  const browser = await openBrowser()
  try {
    const c = await visitor(browser, 390)
    await c.page.goto(familySite + '/#agent')
    await c.fill('handle', owner.handle)
    await c.fill('password', owner.password)
    await fits(c, 'little-login')
    await c.loc('#login button.solid').click()
    await c.loc('.agent-layout').waitFor()
    await fits(c, 'little-agent')
    await c.click('post')
    await c.loc('[name=image]').setInputFiles(asset('photos/100.jpg'))
    await fits(c, 'little-post')
    await c.click('close')
    await c.page.goto(familySite + '/?visit=detail#listing-' + p.id)
    await c.loc('.trade-warning').waitFor()
    await fits(c, 'little-item')
    await c.click('report-item:' + p.id)
    await fits(c, 'little-report')
    await c.fill('details', 'Test report')
    await c.loc('#safety-report button').click()
    await c.loc('dialog').waitFor({ state: 'hidden' })
    assert.equal((await run('select listing from bb_reports where listing=$1', [p.id])).length, 1)
    await c.click('item:' + p.id)
    await c.click('block:' + p.id)
    await c.page.waitForEvent('load')
    await c.loc('header [data-do=account]').waitFor()
    assert.equal(await c.loc('[data-do="item:' + p.id + '"]').count(), 0)
    const d = await visitor(browser, 390)
    await d.login(owner)
    await d.click('account')
    await d.click('blocks')
    await d.loc('.block-list').waitFor()
    await fits(d, 'bb-blocks')
    await d.click('unblock:' + peer.id)
    await d.page.waitForEvent('load')
    await d.ready()
    await d.click('new')
    await d.loc('#files').setInputFiles(asset('photos/100.jpg'))
    await d.loc('#previews img').waitFor()
    await fits(d, 'bb-new')
    await d.click('close')
    await d.go('/room.html#' + token)
    await d.loc('[data-action="block:1"]').waitFor()
    await fits(d, 'bb-room')
    await d.act('block:1')
    await d.loc('#send').waitFor({ state: 'hidden' })
    await c.page.goto(familySite + '/room.html#' + token)
    await c.loc('.trade-warning').waitFor()
    await fits(c, 'little-room')
    assert.equal(c.model.length + d.model.length, 0)
    healthy()
  } finally {
    await browser.close()
  }
})
