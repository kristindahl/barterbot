import { createClient } from 'npm:@supabase/supabase-js@2.89.0'
import { digest, importer, Problem } from './demo-import.mjs'
import { images } from './demo-photos.js'
import { maxSize } from '../public/demo-format.js'
const origins = ['https://barterbot-market.vercel.app', 'https://little-again-swap.vercel.app']
const operator = Deno.env.get('DEMO_OPERATOR_SHA256') || ''
const db = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { autoRefreshToken: false, persistSession: false },
})
const dispatch = importer(db, operator, async (path) => {
  if (!Object.hasOwn(images, path)) throw new Problem('Unrecognized catalog photo.')
  const r = await fetch(origins[0] + '/' + path, {
    redirect: 'error',
    credentials: 'omit',
    signal: AbortSignal.timeout(10000),
  })
  const bytes = await r.arrayBuffer()
  if (!r.ok || bytes.byteLength > 350000 || (await digest(bytes)) !== images[path])
    throw new Problem('Catalog photo changed. Review the image before importing.')
  return bytes
})
Deno.serve(async (req) => {
  const origin = req.headers.get('Origin')
  if (!origins.includes(origin)) return new Response(null, { status: 403 })
  const headers = {
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization,content-type',
  }
  const reply = (data, status = 200) => Response.json(data, { status, headers })
  if (req.method === 'OPTIONS') return new Response(null, { headers })
  const bearer = req.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (req.method !== 'POST' || !bearer) return reply({ error: 'Sign in first.' }, 401)
  try {
    if (
      !req.headers.get('content-type')?.startsWith('application/json') ||
      Number(req.headers.get('content-length')) > maxSize + 1024
    )
      return reply({ error: 'Invalid file.' }, 400)
    const raw = await req.text()
    if (raw.length > maxSize + 1024) return reply({ error: 'File too large.' }, 413)
    return reply(await dispatch(bearer, JSON.parse(raw)))
  } catch (e) {
    if (e instanceof Problem) return reply({ error: e.message }, e.message.startsWith('Sign in') ? 403 : 400)
    return reply({ error: 'Could not finish. Review the same file again to check progress.' }, 503)
  }
})
