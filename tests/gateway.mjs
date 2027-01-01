// Isolated route test. No outbound calls, accounts or billing.
import assert from 'node:assert/strict'
import handler from '../api/inference/chat/completions.mjs'
process.env.CRON_SECRET = 'test-only'.repeat(6)
const settlements = []
let balance = 15,
  canCall = true,
  modelCalls = 0,
  code
const request = {
  method: 'POST',
  headers: { authorization: 'Bearer fixture', 'x-vercel-oidc-token': 'fixture-oidc' },
  body: {
    messages: [
      { role: 'system', content: 'You are a barter agent.' },
      { role: 'user', content: 'Example' },
    ],
    response_format: { type: 'json_schema', json_schema: { name: 'barter' } },
  },
}
const response = {
  setHeader() {},
  status(s) {
    code = s
    return this
  },
  json() {},
  write() {},
  end() {
    code = 200
  },
}
globalThis.fetch = async (url, options) => {
  if (url.endsWith('/market')) {
    const packet = JSON.parse(options.body)
    if (packet.action === 'settle') {
      assert.equal(packet.ticket, 'reserved')
      assert.notEqual(options.headers.authorization, 'Bearer fixture')
      settlements.push(packet.cost)
      return Response.json({ settled: true })
    }
    assert.equal(packet.action, 'quota')
    assert.equal(options.headers.authorization, 'Bearer fixture')
    assert.equal(options.headers['x-bb-meter'].length, 64)
    return Response.json({ ticket: 'reserved' }, { status: canCall ? 200 : 429 })
  }
  assert.equal(options.headers.authorization, 'Bearer fixture-oidc')
  if (url.endsWith('/credits')) return Response.json({ balance })
  assert.equal(url, 'https://ai-gateway.vercel.sh/v1/chat/completions')
  const body = JSON.parse(options.body)
  assert.equal(body.model, 'openai/gpt-4.1-nano')
  assert.equal(body.max_tokens, 220)
  modelCalls++
  assert.equal(body.stream_options.include_usage, true)
  return new Response('data: {"usage":{"prompt_tokens":205,"completion_tokens":32}}\n\ndata: [DONE]\n\n')
}
await handler(request, response)
assert.equal(code, 200)
assert.equal(modelCalls, 1)
for (const n of [0, 0.001, null, 'invalid']) {
  balance = n
  await handler(request, response)
  assert.equal(code, 503)
}
assert.deepEqual(settlements, [33300, 0, 0, 0, 0])
balance = 15
canCall = false
await handler(request, response)
assert.equal(code, 429)
await handler({ ...request, headers: {} }, response)
assert.equal(code, 401)
assert.equal(modelCalls, 1)
console.log('Gateway quota, balance, session, model, OIDC and response bounds verified in isolation.')
