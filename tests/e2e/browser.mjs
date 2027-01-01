// The browser cannot use a live origin. All traffic terminates in this test process.
// A dead proxy is an extra backstop for any request outside Playwright routing.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { local, images, providerLogin } from './database.mjs'
import { fileURLToPath } from 'node:url'
export const site = 'https://marketplace.test'
export const familySite = 'https://little-again.test'
export const asset = (path) => fileURLToPath(new URL('../../public/' + path, import.meta.url))
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization,content-type,apikey',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
}
const mime = {
  js: 'text/javascript',
  mjs: 'text/javascript',
  html: 'text/html',
  css: 'text/css',
  json: 'application/json',
  jpg: 'image/jpeg',
  woff2: 'font/woff2',
  svg: 'image/svg+xml',
  txt: 'text/plain',
}
const endpoint = new URL((await readFile(asset('exchange.js'), 'utf8')).match(/https:[^']+/)[0])
const errors = []
export async function openBrowser() {
  return chromium.launch({
    headless: true,
    channel: process.env.BB_CHROME === '1' ? 'chrome' : undefined,
    proxy: { server: 'http://127.0.0.1:1' },
  })
}
export async function visitor(browser, width = 1230) {
  const ctx = await browser.newContext({ viewport: { width, height: 880 }, serviceWorkers: 'block' })
  const calls = [],
    model = [],
    codes = new Map()
  await ctx.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname
    const send = (json, status = 200) => route.fulfill({ status, json, headers: cors })
    try {
      if (req.method() === 'OPTIONS') return send({})
      if (url.origin === endpoint.origin) {
        if (path === '/functions/v1/demo-import') return send({ ok: false }, 403)
        if (path === endpoint.pathname) {
          const body = req.postDataJSON()
          const result = await local(body, req.headers().authorization?.slice(7))
          const data = await result.json()
          calls.push({ action: body.action, status: result.status, error: data.error })
          return send(data, result.status)
        }
        if (path === '/auth/v1/settings')
          return send({ external: { google: true, facebook: true, x: true, twitter: true } })
        if (path === '/auth/v1/authorize') {
          const params = url.searchParams,
            code = crypto.randomUUID()
          assert.equal(params.get('code_challenge_method'), 's256')
          const target = params.get('redirect_to')
          assert([site + '/', familySite + '/'].includes(target))
          assert.equal(target, new URL(req.frame().url()).origin + '/')
          codes.set(code, { provider: params.get('provider'), challenge: params.get('code_challenge') })
          return route.fulfill({ status: 302, headers: { location: target + '?code=' + code } })
        }
        if (path === '/auth/v1/token') {
          const { auth_code, code_verifier } = req.postDataJSON()
          assert(code_verifier && codes.has(auth_code))
          const { provider, challenge } = codes.get(auth_code)
          assert.equal(
            Buffer.from(await crypto.subtle.digest('SHA-256', Buffer.from(code_verifier))).toString(
              'base64url',
            ),
            challenge,
          )
          codes.delete(auth_code)
          return send(await providerLogin(provider))
        }
        if (path.startsWith('/storage/v1/object/public/market/')) {
          const body = images.get(path.split('/market/')[1])
          assert(body, 'Missing uploaded photo')
          return route.fulfill({ body: Buffer.from(body), contentType: 'image/jpeg', headers: cors })
        }
      }
      if ([site, familySite].includes(url.origin) && path === '/api/inference/chat/completions') {
        const { messages } = req.postDataJSON()
        model.push(messages)
        const d = JSON.parse(messages[1].content)
        const result = d.options
          ? { id: d.options[0].id, message: 'Found a candidate.' }
          : d.offeredObjects
            ? {
                purpose: 'making espresso',
                fit: 'requested',
                route: d.offeredObjects[0].code,
                window: d.allowedTimes[0],
                message: 'Try this swap.',
              }
            : d.available
              ? { decision: 'revise', window: d.available[0], message: 'Shared time.' }
              : {
                  purpose: 'making espresso',
                  fit: 'requested',
                  window: d.availableTimes[0],
                  decision: d.differenceAtPickup
                    ? 'counter_cash'
                    : d.availableTimes.includes(d.proposedTime)
                      ? 'recommend'
                      : 'counter',
                  message: 'The exchange fits.',
                }
        const frame = {
          model: 'fixture',
          choices: [{ delta: { content: JSON.stringify(result) }, finish_reason: 'stop' }],
        }
        return route.fulfill({
          contentType: 'text/event-stream',
          body: 'data: ' + JSON.stringify(frame) + '\n\ndata: [DONE]\n\n',
        })
      }
      if (url.origin === familySite && path === '/') {
        return route.fulfill({
          body: await readFile(asset('../little/index.html')),
          contentType: 'text/html',
        })
      }
      if (url.origin === familySite && path === '/playroom.jpg') return route.fulfill({ status: 204 })
      if ([site, familySite].includes(url.origin) && req.method() === 'GET') {
        const name = path === '/' ? 'index.html' : path.slice(1)
        assert(/^[a-zA-Z0-9_./-]+$/.test(name) && !name.includes('..'))
        if (name === 'favicon.ico') return route.fulfill({ status: 204 })
        return await route.fulfill({
          body: await readFile(asset(name)),
          contentType: mime[name.split('.').pop()],
        })
      }
      throw Error('Unexpected network request ' + url.origin + path)
    } catch (e) {
      errors.push(e.message)
      await route.abort().catch(() => {})
    }
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(5500)
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('dialog', (dialog) => dialog.accept())
  const loc = (s) => page.locator(s)
  const click = (cmd) =>
    loc('[data-do="' + cmd + '"]:visible')
      .first()
      .click()
  const act = (cmd) => loc('[data-action="' + cmd + '"]').click()
  const fill = (name, value) => loc('dialog [name="' + name + '"]').fill(value)
  const select = (name, value) => loc('dialog [name="' + name + '"]').selectOption({ label: value })
  const submit = () => loc('dialog form button.primary').click()
  const ready = () => loc('#tools button').first().waitFor()
  const go = async (path = '/') => {
    await page.goto(site + path.replace('#', '?visit=' + crypto.randomUUID() + '#'))
    if (!path.includes('room.html')) await ready()
  }
  async function login(user, join = false) {
    await go()
    await click(join ? 'register' : 'login')
    await fill('handle', user.handle)
    await fill('password', user.password)
    if (join) await fill('area', user.area || 'Ballard')
    await submit()
    await loc('#tools [data-do="account"]').waitFor()
    if (join) {
      await loc('dialog[open]').waitFor()
      await click('close')
    }
  }
  const logout = async () => {
    await click('account')
    await click('logout')
    await loc('#tools [data-do="login"]').waitFor()
  }
  return { ctx, page, calls, model, loc, click, act, fill, select, submit, go, login, logout, ready }
}
export function healthy() {
  assert.deepEqual(errors, [])
}
