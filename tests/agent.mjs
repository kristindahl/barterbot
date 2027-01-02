// Run with Node 24+. All requests use two in-memory fixture origins.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { adjustment, defaultsForAgent, eligible, windows } from '../public/matching.js'
import { consumeAgentBudget, consumeRemoteBudget } from '../public/runtime/runner.js'
import { RemoteRegistry } from '../public/runtime/remote.js'
import { filterSlyData } from '../public/runtime/kernel.js'
const origin = 'https://market.example'
const other = 'https://peer.example'
globalThis.location = new URL(origin)
globalThis.sessionStorage = { getItem: () => JSON.stringify({ token: 'test-session' }) }
let haggle = false
let splitOffer = false
let allow = false,
  invalid = false,
  peerCalls = 0,
  rejectRevision = false,
  rejectItem = false,
  prompts = [],
  savedEvents = []
globalThis.confirm = () => allow
globalThis.fetch = async (url, options = {}) => {
  const target = new URL(url, origin)
  if (target.origin === other) peerCalls++
  if (target.pathname.endsWith('/chat/completions')) {
    if (target.origin === 'https://router.example') {
      assert.equal(options.headers.Authorization, 'Bearer private-fixture')
      assert.equal(JSON.parse(options.body).model, 'fixture-model')
      assert.equal(options.redirect, 'error')
    } else {
      assert.equal(target.origin, origin)
      assert.equal(options.headers.Authorization, 'Bearer test-session')
      const { messages, response_format } = JSON.parse(options.body)
      assert(messages[0].content.startsWith('You are a barter agent.'))
      assert.equal(response_format.json_schema.name, 'barter')
      assert(Buffer.byteLength(JSON.stringify({ messages, response_format })) <= 6100)
    }
    const { messages } = JSON.parse(options.body)
    const data = JSON.parse(messages[1].content)
    prompts.push(messages)
    const reply = data.keep
      ? {
          reply: 'I’ll pass. I’d rather keep my desk for now.',
          alternative: 'No thanks.',
          brief: 'I’ll pass.',
        }
      : data.publicInstructions
        ? { summary: data.description }
        : data.offeredObjects
          ? {
              purpose: 'making espresso',
              basis: 'item',
              warm: 'That espresso machine caught my eye. Could you add $30?',
              fit: 'requested',
              route: data.offeredObjects.at(-1).code,
              window: windows[0],
              chatReply: 'The espresso machine matches the kitchen item I requested.',
            }
          : data.available
            ? {
                ...(rejectRevision ? { basis: 'item', warm: 'Sorry, no.' } : {}),
                decision: rejectRevision
                  ? 'decline'
                  : haggle && data.counter_price
                    ? 'counter_price'
                    : 'revise',
                window: data.available[0],
                message: rejectRevision
                  ? 'This costs more than the benefit to my owner.'
                  : 'I’ll see you then.',
              }
            : data.options
              ? { id: data.options[0].id, message: 'Selection' }
              : {
                  purpose: 'working while standing',
                  fit: rejectItem ? 'unrelated' : 'requested',
                  decision: data.differenceAtPickup
                    ? splitOffer
                      ? 'counter_split'
                      : 'counter_cash'
                    : data.availableTimes.includes(data.proposedTime)
                      ? 'recommend'
                      : 'counter',
                  window: data.availableTimes.includes(data.proposedTime)
                    ? data.proposedTime
                    : data.availableTimes[0],
                  message: 'Check',
                }
    return new Response(
      'data: ' +
        JSON.stringify({
          model: 'fixture',
          choices: [{ delta: { content: JSON.stringify(reply) }, finish_reason: 'stop' }],
        }) +
        '\n\ndata: [DONE]\n\n',
      { headers: { 'Content-Type': 'text/event-stream' } },
    )
  }
  assert.equal(options.credentials, 'omit')
  assert.equal(options.redirect, 'error')
  assert.ok(!options.headers?.Authorization)
  const path = target.pathname
  const doc = JSON.parse(await readFile(new URL('../public' + path, import.meta.url), 'utf8'))
  if (invalid && path.endsWith('mia.network.json')) doc.tools.push(doc.tools[0])
  if (target.origin === other && path.endsWith('agent-manifest.json'))
    doc.llm_router.base_url = other + '/untrusted'
  return Response.json(doc)
}
const { inspect, negotiate, trace, setRouter, customRouter } = await import('../public/agents.js')
await assert.rejects(inspect(other + '/members/mia'), /denied/)
assert.equal(peerCalls, 0)
allow = true
await assert.rejects(inspect(other + '/members/unknown'), /No published network/)
invalid = true
await assert.rejects(inspect(other + '/members/mia'), /duplicate/)
assert.equal(prompts.length, 0)
invalid = false
assert.match(await inspect(other + '/members/mia'), /Mia Rivera/)
assert.ok(peerCalls > 0)
setRouter('https://router.example/v1', 'fixture-model', 'private-fixture')
assert.ok(customRouter())
assert.match(await inspect(other + '/members/mia'), /Mia Rivera/)
assert.doesNotMatch(JSON.stringify([prompts, trace.events]), /private-fixture|test-session/)
setRouter()
assert.ok(!customRouter())
assert.throws(() => new RemoteRegistry().checkCycle([other + '::mia'], other, 'mia'), /cycle/)
assert.match(consumeRemoteBudget({ deadline: Infinity, remoteCalls: 3, maxRemoteCalls: 3 }, other), /limit/)
assert.match(consumeAgentBudget({ deadline: Infinity, agentCalls: 1, maxAgentCalls: 1 }), /limit/)
assert.deepEqual(filterSlyData({ secret: 'private' }, []), {})
const a = { ...defaultsForAgent(), wishlist: ['private phrase'], style: 'Flexible', cash: true, cap: 55 }
const desk = {
  id: 'd',
  owner: 0,
  title: 'Desk',
  area: 'Ballard',
  cat: 'Furniture',
  want: 'Espresso machine',
  value: 380,
  method: 'Meet nearby',
  floor: 373,
}
const coffee = {
  ...desk,
  id: 'e',
  title: 'Espresso machine',
  value: 350,
  owner: 2,
  allowCash: true,
  want: 'Bike',
  hours: windows[1],
  loops: true,
}
const bike = { ...coffee, id: 'b', title: 'Bike', value: 390, owner: 1, want: 'Desk', hours: 'Flexible' }
const prefs = {
  market: [{ ...coffee, want: 'Desk' }],
  windows,
  loops: true,
  radius: 15,
  services: true,
  closed: [],
  wishes: [],
  agent: a,
}
assert.equal(adjustment(desk, coffee, a), -30)
for (const x of [
  { allowCash: false },
  { method: 'Remote' },
  { cat: 'Services' },
  { mode: 'Cash only' },
  { value: 500 },
])
  assert.equal(adjustment(desk, { ...coffee, ...x }, a), 0)
assert.equal(eligible(desk, [coffee], null, { ...prefs, agent: defaultsForAgent() }).incoming.length, 0)
const run = (me, options) =>
  negotiate(me, 'e', options, (e) => savedEvents.push(e), AbortSignal.timeout(5000))
const direct = await run(desk, prefs)
assert.equal(direct.adjustment, -30)
assert(savedEvents.some((e) => e.text === 'That espresso machine caught my eye. Could you add $30?'))
assert.ok(prompts.some(([system]) => system.content.includes('Judge the incoming item')))
assert.ok(savedEvents.some((e) => /\$30/.test(e.text)))
assert.doesNotMatch(JSON.stringify(savedEvents), /matches the kitchen item/)
assert.doesNotMatch(JSON.stringify(prompts), /Friendly voice|Direct voice|Collaborative voice/)
assert.doesNotMatch(JSON.stringify(prompts), /matches the kitchen item/)
assert.deepEqual(direct.ids, ['d', 'e'])
const loop = await run({ ...desk, floor: 300 }, { ...prefs, market: [coffee, bike] })
assert.deepEqual(loop.ids, ['d', 'b', 'e'])
assert.equal(loop.round, 2)
assert.equal(loop.adjustment, 0)
assert.equal(loop.window, windows[1])
assert.ok(savedEvents.some((e) => e.decision === 'counter'))
assert.ok(
  savedEvents.some(
    (e) => e.text?.toLowerCase().includes(windows[1].toLowerCase()) && e.text?.includes('works'),
  ),
)
assert.doesNotMatch(JSON.stringify(savedEvents), /see you then/i)
assert.ok(trace.events.some((e) => e.action === 'preferences' && e.status === 'succeeded'))
assert.doesNotMatch(JSON.stringify(prompts), /private phrase|test-session|373|["']floor["']/)
// Model and cross-site payloads see item ordering only.
const rated = {
  ...coffee,
  want: 'Desk',
  id: 'better',
  owner: 3,
  reputation: { roles: { trader: { average: 4.731946, count: 4 } }, joined: 'private-month' },
}
const pref = { ...prefs, agent: { ...a, preferRated: true }, market: [coffee, rated] }
assert.deepEqual(
  eligible(desk, pref.market, null, prefs).incoming.map((p) => p.id),
  ['e', 'better'],
)
assert.deepEqual(
  eligible(desk, pref.market, null, pref).incoming.map((p) => p.id),
  ['better', 'e'],
)
assert.deepEqual(
  eligible(desk, pref.market, 'e', pref).incoming.map((p) => p.id),
  ['e'],
)
await negotiate(desk, null, pref, () => {}, AbortSignal.timeout(5000))
assert.equal(
  JSON.parse(prompts.findLast(([_, msg]) => JSON.parse(msg.content).options)[1].content).options[0].id,
  'better',
)
assert.doesNotMatch(JSON.stringify([prompts, trace.events]), /private-month|preferRated|reputation|4\.731946/)
// Direct swaps can request full value or meet in the middle.
const cheap = { ...desk, value: 320, floor: 260 }
const higher = { ...coffee, want: 'Desk', hours: 'Flexible' }
const bid = await run(cheap, { ...prefs, market: [higher] })
assert.equal(bid.adjustment, 30)
assert.equal(bid.round, 2)
assert(savedEvents.some((e) => e.terms?.includes('Requests $30')))
haggle = true
assert.equal((await run(cheap, { ...prefs, market: [higher] })).adjustment, 15)
haggle = false
splitOffer = true
const partial = await run(cheap, { ...prefs, market: [higher] })
assert.equal(partial.adjustment, 15)
assert(savedEvents.some((e) => e.terms?.includes('Requests $15')))
splitOffer = false
assert.equal((await run(cheap, { ...prefs, market: [{ ...higher, allowCash: false }] })).adjustment, 0)
rejectRevision = true
assert.equal(await run(cheap, { ...prefs, market: [higher] }), null)
assert.equal(savedEvents.at(-1).label, 'Walked away')
assert.deepEqual(JSON.parse(prompts.at(-1)[1].content), { keep: 'Desk' })
assert.equal(savedEvents.at(-1).text, 'I’ll pass. I’d rather keep my desk for now.')
rejectRevision = false
rejectItem = true
assert.equal(await run(cheap, { ...prefs, market: [higher] }), null)
assert.equal(savedEvents.at(-2).decision, 'decline')
rejectItem = false
const calls = prompts.length
setRouter('https://router.example/v1', 'fixture-model', 'private-fixture')
const guest = await run({ ...desk, floor: 300 }, { ...prefs, market: [coffee, bike], guestPreview: true })
assert.deepEqual(guest.ids, ['d', 'b', 'e'])
assert.equal(guest.round, 2)
setRouter()
assert.equal(prompts.length, calls)
console.log(
  'Passed private constraints, direct and 3-way routes, counteroffers, site actions, peer consent, custom router isolation, exact selection, invalid graph, origin and budget checks.',
)
const { testBoundaries } = await import('../public/audit.js')
assert.equal(testBoundaries().split('\n\n').length, 5)
console.log('Passed the five visible runtime checks.')
