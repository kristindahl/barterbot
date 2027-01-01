import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { SQL, api, register, run, client, images, read } from './database.mjs'
import { openBrowser, visitor, healthy, site, familySite, asset } from './browser.mjs'
import { validate, username, cities, catalog, photoPath } from '../../public/demo-format.js'
import { places } from '../../public/matching.js'
import { images as reviewed } from '../../backend/demo-photos.js'
import { digest, importer } from '../../backend/demo-import.mjs'
after(() => SQL.close())
const sample = JSON.parse(
  read('../../public/GrokBot-prompt.txt')
    .split('\n')
    .find((s) => s.startsWith('{"batch"')),
)
const file = {
  batch: 'boston01',
  owners: Array.from({ length: 30 }, (_, i) => ({
    ...structuredClone(sample.owners[0]),
    user: 'person' + i,
  })),
}
const operator = await register('operator'),
  normal = await register('member')
const photo = (path) => readFile(asset(path))
const db = client(),
  operatorId = await digest(operator.id)
const execute = importer(db, operatorId, photo)
const dispatch = (d) => execute(operator.token, d)
const preview = (file) => dispatch({ action: 'preview', file })
const password = 'abc123'.repeat(8)
test('Prompt, cities, photos, validation and operator access', async () => {
  assert.deepEqual(validate(file), { barterbot: 60, littleagain: 30 })
  for (const city of cities) assert(Object.hasOwn(places, city + ', MA'))
  for (const code of Object.keys(catalog)) {
    const path = photoPath(code),
      bytes = await photo(path)
    assert(bytes.length <= 350000)
    assert.equal(await digest(bytes), reviewed[path])
  }
  for (const change of [
    (f) => f.owners.push(f.owners[0]),
    (f) => (f.owners[0].user = 'person1'),
    (f) => (f.owners[0].password = 'bad'),
    (f) => (f.owners[0].away = true),
    (f) => (f.owners[0].listings[0].site = 'littleagain'),
    (f) => (f.owners[0].listings[0].minimum = 9999),
    (f) => (f.owners[0].listings[0].item = '__proto__'),
    (f) => (f.owners[0].listings[0].details = '<img src=x>'),
    (f) => (f.owners[0].listings[0].photos = ['https://example.org/']),
  ]) {
    const f = structuredClone(file)
    change(f)
    await assert.rejects(preview(f))
  }
  for (const token of [null, 'bad', normal.token])
    await assert.rejects(execute(token, { action: 'preview', file }), /operator/)
  assert.equal(images.size, 0)
})
test('30 owners and 90 listings, retry, credential access, isolation and scoped removal', async () => {
  const { stamp, existing } = await preview(file)
  assert.deepEqual(existing, [])
  const create = (index) =>
    dispatch({ action: 'create', file, stamp, index, confirm: 'IMPORT boston01', password })
  const remove = (index) => dispatch({ action: 'remove', file, stamp, index, confirm: 'REMOVE boston01' })
  for (let i = 0; i < 30; i++) assert.equal((await create(i)).status, 'created')
  assert.equal((await preview(file)).existing.length, 30)
  assert.equal((await create(0)).status, 'existing')
  assert.equal(images.size, 90)
  const copy = structuredClone(file)
  copy.owners[0].bio = 'Changed'
  await assert.rejects(preview(copy), /conflict/)
  const login = await api(null, 'login', { handle: username(file.batch, file.owners[0]), password })
  const { account } = await api(login.token, 'browse')
  assert.equal(account.profile.demo, true)
  assert.equal(account.profile.agent.away, false)
  const saved = await api(login.token, 'save', { revision: account.revision, profile: account.profile })
  assert.equal(saved.revision, 2)
  for (const [site, count] of [
    ['barterbot', 60],
    ['littleagain', 30],
  ]) {
    const { market } = await normal.call('browse', { site })
    assert.equal(market.length, count)
    assert(market.every((p) => p.demo && p.sample && !('floor' in p) && !('cap' in p)))
    assert((await api(login.token, 'browse', { site })).market.every((p) => p.demo && !p.sample))
    await normal.call('create', { ids: [market[0].id] }, 403)
  }
  assert.equal((await run('select * from bb_spend')).length, 0)
  assert.equal((await run('select * from bb_rooms')).length, 0)
  await assert.rejects(dispatch({ action: 'remove', index: 1, file, stamp, confirm: 'REMOVE wrong' }))
  for (let i = 0; i < 30; i++) assert.equal((await remove(i)).status, 'removed')
  assert.equal((await remove(1)).status, 'absent')
  assert.equal(images.size, 0)
  assert.equal((await run('select * from bb_members')).length, 2)
})
test('A failed upload cleans up its own files and login. Unrelated handles stay protected.', async () => {
  const imageCount = images.size
  const before = await run('select id from auth.users order by id')
  const bucket = db.storage.from('market')
  let n = 0
  const failure = importer(
    {
      ...db,
      storage: {
        from: () => ({
          ...bucket,
          upload: (...args) => (++n === 2 ? { error: true } : bucket.upload(...args)),
        }),
      },
    },
    operatorId,
    photo,
  )
  const { stamp } = await preview(sample)
  await assert.rejects(
    failure(operator.token, {
      action: 'create',
      index: 0,
      file: sample,
      password,
      stamp,
      confirm: 'IMPORT boston01',
    }),
    /upload/,
  )
  assert.deepEqual(await run('select id from auth.users order by id'), before)
  assert.equal(images.size, imageCount)
  const other = await register('demo_boston01_robin')
  await assert.rejects(preview(sample), /already in use/)
  await assert.rejects(
    dispatch({ action: 'remove', index: 0, stamp, file: sample, confirm: 'REMOVE boston01' }),
  )
  assert.equal((await other.call('browse')).account.id, other.id)
})
test('BarterBot preview and import, Little Again preview and removal, no AI', async () => {
  const browser = await openBrowser()
  try {
    const batch = { batch: 'tiny', owners: sample.owners }
    for (const origin of [site, familySite]) {
      const { page, loc, model, ctx } = await visitor(browser, origin === site ? 1200 : 375)
      await page.addInitScript(
        (token) => sessionStorage.setItem('bb-session', JSON.stringify({ token })),
        operator.token,
      )
      await page.route('**/functions/v1/demo-import', async (route) => {
        const req = route.request()
        const result = await execute(req.headers().authorization.slice(7), req.postDataJSON())
        await route.fulfill({ json: result, headers: { 'access-control-allow-origin': '*' } })
      })
      await page.goto(origin)
      await loc('[data-do="account"]:visible').first().click()
      await loc('#import-tool').click()
      await page.waitForURL(origin + '/import.html')
      await loc('#pick').setInputFiles({
        name: 'tiny.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(batch)),
      })
      await loc('#people details').waitFor()
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      assert(await loc('#publish').isDisabled())
      if (origin === site) {
        const save = page.waitForEvent('download')
        await loc('#save').click()
        const download = await save
        const credentials = JSON.parse(await readFile(await download.path(), 'utf8'))
        await loc('#confirm').fill('IMPORT tiny')
        await loc('#publish').click()
        await loc('#progress').filter({ hasText: '1 account imported' }).waitFor()
        assert(
          (await api(null, 'login', { handle: 'demo_tiny_robin', password: credentials.demo_tiny_robin }))
            .token,
        )
      } else {
        assert.match(await loc('#people').innerText(), /Already imported/)
        await loc('#confirm').fill('REMOVE tiny')
        await loc('#remove').click()
        await loc('#progress').filter({ hasText: '1 account removed' }).waitFor()
      }
      await loc('#preview').waitFor()
      assert.equal(model.length, 0)
      healthy()
      await ctx.close()
    }
  } finally {
    await browser.close()
  }
})
