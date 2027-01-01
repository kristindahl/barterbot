import { market } from './worker.mjs'

// Integer billionths of a dollar. Bill uncached prices as a conservative floor.
// 6,100 UTF-8 bytes + schema framing and at most 220 generated tokens fit a $0.001 hold.
export const hold = 1_000_000
export function charge(usage) {
  const input = usage?.prompt_tokens,
    output = usage?.completion_tokens
  const listed = Number(usage?.cost)
  const billed = Number.isFinite(listed) && listed > 0 ? Math.ceil(listed * 1e9) : 0
  if (!Number.isSafeInteger(input) || input <= 0 || !Number.isSafeInteger(output) || output < 0)
    return Math.max(hold, billed)
  return Math.max(billed, input * 100 + output * 400)
}
export async function settle(ticket, cost) {
  if (!ticket) throw Error('Missing AI reservation')
  try {
    const result = await market('away', { action: 'settle', ticket, cost })
    if (!result.settled) throw Error()
  } catch {
    // The existing full hold remains in force after a failed settlement. Never repeat inference.
    console.error('AI settlement unconfirmed')
  }
}
export async function prepaid(oidc) {
  const credit = await fetch('https://ai-gateway.vercel.sh/v1/credits', {
    headers: { authorization: 'Bearer ' + oidc },
    cache: 'no-store',
    signal: AbortSignal.timeout(9000),
  })
  const state = credit.ok ? await credit.json() : {}
  return Number(state.balance) >= 0.01 && !state.token_pass
}
export function streamCost(raw) {
  let usage
  for (const line of raw.split('\n')) {
    if (!line.startsWith('data:')) continue
    try {
      const chunk = JSON.parse(line.slice(5))
      if (chunk.usage) usage = chunk.usage
    } catch {}
  }
  return charge(usage)
}
