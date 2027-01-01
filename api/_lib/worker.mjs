import { createHash, timingSafeEqual } from 'node:crypto'
export const sha = (value) => createHash('sha256').update(value).digest('hex')
export function allowed(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  const key = process.env.CRON_SECRET
  return (
    req.method === 'GET' &&
    key?.length >= 32 &&
    timingSafeEqual(Buffer.from(sha(req.headers.authorization || '')), Buffer.from(sha('Bearer ' + key)))
  )
}
export async function market(purpose, payload) {
  const family = process.env.FAMILY_METER
  if (family && payload.action !== 'settle') throw Error('Settlement only.')
  const token = family || sha(purpose + ':' + process.env.CRON_SECRET)
  const res = await fetch('https://project-ref.invalid/functions/v1/market', {
    method: 'POST',
    redirect: 'error',
    cache: 'no-store',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify(family ? { ...payload, family: true } : payload),
    signal: AbortSignal.timeout(30000),
  })
  if (!res.ok) throw Error('Worker request ' + res.status)
  return res.json()
}
