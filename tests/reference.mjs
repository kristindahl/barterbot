// Live public interoperability test. No tokens, accounts, or inference.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
const host = 'https://market.example'
globalThis.location = new URL(host)
const { inspect, referenceURL, trace } = await import('../public/agents.js')
const root = new URL('.', referenceURL).href,
  files = []
const read = globalThis.fetch
let prompts = 0
globalThis.confirm = (msg) => {
  prompts++
  return prompts === 2 && msg.includes(root) && msg.includes('golden_basic.network.json')
}
globalThis.fetch = async (url, options) => {
  const u = new URL(url)
  assert.equal(options.credentials, 'omit')
  assert.equal(options.redirect, 'error')
  assert.ok(!options.headers?.Authorization)
  if (u.origin === host)
    return new Response(await readFile(new URL('../public' + u.pathname, import.meta.url)))
  assert.ok(u.href.startsWith(root))
  files.push(u.pathname.split('/').pop())
  const res = await read(u, options)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('access-control-allow-origin'), '*')
  return res
}
await assert.rejects(inspect(referenceURL, true), /Contact denied/)
assert.deepEqual(files, [])
const text = await inspect(referenceURL, true)
assert.equal(prompts, 2)
assert.equal(files.length, 3)
await assert.rejects(inspect(referenceURL, true), /Contact denied/)
assert.equal(prompts, 3)
assert.equal(files.length, 3)
const { approveFiles } = await import('../public/runtime/public.js')
globalThis.confirm = () => true
const scoped = approveFiles([root + 'links.json'], 'Test scope')
for (const path of ['other.json', 'links.json?extra=1', 'https://other.example/links.json'])
  assert.throws(() => scoped(new URL(path, root)), /Unexpected file/)
assert.equal(files.length, 3)
assert.match(text, /front → helper → front/)
assert.ok(
  files.includes('golden_basic.network.json') &&
    files.includes('agent-manifest.json') &&
    files.includes('links.json'),
)
assert.equal(trace.events.filter((e) => e.kind === 'model_call').length, 0)
console.log(files, text)
