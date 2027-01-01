import { sha } from '../../_lib/worker.mjs'
import { settle, prepaid, streamCost } from '../../_lib/meter.mjs'
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const fail = (status, message) => res.status(status).json({ error: message })
  const auth = req.headers.authorization
  if (req.method !== 'POST' || !auth) return fail(401, 'Sign in first.')
  const { messages, response_format } = req.body || {}
  const encoded = JSON.stringify({ messages, response_format })
  if (
    Buffer.byteLength(encoded) > 6100 ||
    messages?.length !== 2 ||
    messages[0]?.role !== 'system' ||
    messages[1]?.role !== 'user' ||
    typeof messages[1]?.content !== 'string' ||
    !messages[0]?.content?.startsWith('You are a barter agent.') ||
    response_format?.json_schema?.name !== 'barter'
  )
    return fail(400, 'Narrow your search and retry.')
  const oidc = req.headers['x-vercel-oidc-token'] || process.env.VERCEL_OIDC_TOKEN
  const family = process.env.FAMILY_METER
  if (!oidc || !(family || process.env.CRON_SECRET)) return fail(503, 'AI unavailable.')
  // Existing prepaid balance only. Project OIDC carries the separate $1 monthly Gateway limit.
  const guard = await fetch('https://project-ref.invalid/functions/v1/market', {
    method: 'POST',
    headers: {
      authorization: auth,
      'content-type': 'application/json',
      'x-bb-meter': family || sha('away:' + process.env.CRON_SECRET),
    },
    body: JSON.stringify({ action: 'quota', family: !!family }),
  })
  if (!guard.ok) return fail(guard.status, 'Sign in or retry later.')
  const { ticket } = await guard.json()
  if (!ticket) return fail(503, 'AI unavailable.')
  if (!(await prepaid(oidc).catch(() => false))) {
    await settle(ticket, 0)
    return fail(503, 'credits')
  }
  const result = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + oidc, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: 'openai/gpt-4.1-nano',
      messages: messages.map(({ role, content }) => ({ role, content })),
      max_tokens: 220,
      stream: true,
      stream_options: { include_usage: true },
      response_format,
    }),
    signal: AbortSignal.timeout(30000),
  })
  if (!result.ok) {
    // Never forward provider details, prompts or account-specific links.
    const info = await result.json().catch(() => ({}))
    const error = JSON.stringify(info?.error || '').toLowerCase()
    const reason = /customer_verification_required|payment method|verification required/.test(error)
      ? 'verification'
      : /free.tier|free credits|paid.tier/.test(error)
        ? 'tier'
        : { 400: 'format', 401: 'auth', 402: 'credits', 403: 'access', 404: 'model', 429: 'rate' }[
            result.status
          ] || 'provider'
    return fail(503, reason)
  }
  res.setHeader('Content-Type', 'text/event-stream')
  const chunks = []
  for await (const chunk of result.body) {
    chunks.push(chunk)
    res.write(chunk)
  }
  await settle(ticket, streamCost(Buffer.concat(chunks).toString('utf8')))
  res.end()
}
