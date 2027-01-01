import { Engine, validatePublishedTools } from './runtime/engine.js'
import { RemoteRegistry } from './runtime/remote.js'
import { consumeRemoteBudget } from './runtime/runner.js'
import { filterSlyData } from './runtime/kernel.js'

// Exercise the same guards used for real calls. No network or model requests.
export function testBoundaries() {
  const lines = []
  function expectStop(label, check, pattern) {
    try {
      check()
    } catch (e) {
      if (pattern.test(e.message)) {
        lines.push(label + ' blocked · ' + e.message)
        return
      }
      throw e
    }
    throw Error('Unexpectedly allowed ' + label)
  }
  const peer = 'https://other.example'
  const node = {
    name: 'broker',
    function: { description: 'Example only' },
    instructions: 'Return a description.',
  }
  expectStop('Duplicate agent', () => validatePublishedTools({ tools: [node, { ...node }] }), /duplicate/)
  expectStop('Cycle', () => new RemoteRegistry().checkCycle([peer + '::demo'], peer, 'demo'), /cycle/)
  expectStop(
    'Over budget',
    () => {
      const error = consumeRemoteBudget({ deadline: Infinity, remoteCalls: 2, maxRemoteCalls: 2 }, peer)
      if (error) throw Error(error)
    },
    /limit/,
  )
  expectStop(
    'Denied origin',
    () =>
      new Engine({ originUrl: location.origin })._assertAllowedPeer(peer, {
        peer_policy: { mode: 'open', deny_origins: [peer] },
      }),
    /refusing/,
  )
  if (Object.keys(filterSlyData({ example: 'private' }, [])).length)
    throw Error('Private context was forwarded.')
  lines.push('Private context · zero fields shared by default')
  return lines.join('\n\n')
}
