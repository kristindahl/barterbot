import assert from 'node:assert/strict'
import { charge, hold, streamCost } from '../api/_lib/meter.mjs'
import run from '../api/away.mjs'
assert.equal(charge({ prompt_tokens: 489, completion_tokens: 62 }), 73700)
assert.equal(charge({ prompt_tokens: 100, completion_tokens: 2, cost: 0.0001 }), 100000)
assert.equal(charge(), hold)
assert.equal(streamCost('data: [DONE]'), hold)
assert.equal(streamCost('data: {"usage":{"prompt_tokens":10,"completion_tokens":4}}\r\ndata: [DONE]'), 2600)
process.env.CRON_SECRET = 'fixture'.repeat(8)
let calls = 0,
  stage = 'budget',
  charges = new Map(),
  finished = 0
const seats = [{ listing: { title: 'Desk' } }, { listing: { title: 'Bike' } }]
const batch = Array.from({ length: 8 }, () => ({
  seats,
  slots: ['Sunday afternoon'],
  job: crypto.randomUUID(),
}))
globalThis.fetch = async (url, opts) => {
  if (url.endsWith('/market')) {
    const d = JSON.parse(opts.body)
    if (d.action === 'batch')
      return Response.json(stage === 'budget' ? { batch: [], state: stage } : { batch })
    if (d.action === 'finish') {
      assert.equal(d.turns.length, 2)
      assert.equal(d.turns[1].action, 'accept')
      finished++
      return Response.json({ saved: true })
    }
    assert.equal(d.action, 'settle')
    assert.ok(!charges.has(d.ticket))
    charges.set(d.ticket, d.cost)
    return Response.json({ settled: true })
  }
  if (url.endsWith('/credits')) return Response.json({ balance: 2 })
  calls++
  const prompt = JSON.parse(JSON.parse(opts.body).messages[1].content)
  const message = {
    action: prompt.turns.length ? 'recommend' : 'offer',
    chatReply: 'That time works for me.',
    fit: 'requested',
    slot: 'Sunday afternoon',
  }
  return Response.json({
    usage: { prompt_tokens: 200, completion_tokens: 30 },
    choices: [{ message: { content: JSON.stringify(message) } }],
  })
}
const req = {
  method: 'GET',
  headers: { authorization: 'Bearer ' + process.env.CRON_SECRET, 'x-vercel-oidc-token': 'fixture' },
}
const res = {
  setHeader() {},
  status(n) {
    this.code = n
    return this
  },
  json(d) {
    this.result = d
  },
  end() {},
}
await run({ ...req, headers: {} }, res)
assert.equal(res.code, 401)
await run(req, res)
assert.equal(res.result.state, 'budget')
assert.equal(calls, 0)
stage = 'running'
await run(req, res)
assert.equal(calls, 16)
assert.equal(finished, 8)
assert.equal(charges.size, 8)
for (const work of batch) assert.equal(charges.get(work.job), 64000)
assert.equal(res.result.saved, 8)
console.log(
  'Passed eight-pair batch, two calls per pair, metering, partial use, missing usage and automatic budget pause',
)
