import { put, get, del, list } from '@vercel/blob'
import { allowed, market, sha } from './_lib/worker.mjs'
import { pathOK, site, limit, seal, unpack } from './_lib/archive.mjs'
const prefix = 'barterbot/v1/'
export default async function handler(req, res) {
  if (!allowed(req, res)) return res.status(401).end()
  const key = process.env.BB_ARCHIVE_KEY
  let step = 'config'
  try {
    if (!/^[0-9a-f]{64}$/.test(key || '') || !process.env.BLOB_READ_WRITE_TOKEN) throw Error()
    const today = new Date().toISOString().slice(0, 10)
    const pathname = prefix + today + '.bb'
    step = 'list'
    const { blobs, hasMore } = await list({ prefix })
    if (hasMore) throw Error()
    const previous = blobs
      .filter((p) => /^barterbot\/v1\/\d{4}-\d{2}-\d{2}\.bb$/.test(p.pathname))
      .sort((a, b) => b.pathname.localeCompare(a.pathname))
    let state = 'verified'
    if (!previous.some((p) => p.pathname === pathname)) {
      step = 'records'
      const data = await market('backup', { action: 'snapshot' })
      const size = data.photos.reduce(
        (sum, p) => sum + Number(p.size),
        Buffer.byteLength(JSON.stringify(data)),
      )
      if (!Number.isFinite(size) || size > limit) throw Error()
      step = 'photos'
      for (let i = 0; i < data.photos.length; i += 6) {
        await Promise.all(
          data.photos.slice(i, i + 6).map(async (p) => {
            if (!pathOK(p.path)) throw Error()
            const response = await fetch(site + p.path, {
              redirect: 'error',
              cache: 'no-store',
              signal: AbortSignal.timeout(15000),
            })
            if (!response.ok) throw Error()
            const bytes = Buffer.from(await response.arrayBuffer())
            if (bytes.length !== Number(p.size) || bytes[0] !== 255 || bytes[1] !== 216) throw Error()
            p.bytes = bytes.toString('base64')
            p.sha256 = sha(bytes)
          }),
        )
      }
      step = 'seal'
      const buffer = seal(data, key)
      unpack(buffer, key)
      step = 'upload'
      await put(pathname, buffer, {
        access: 'private',
        contentType: 'application/octet-stream',
        addRandomSuffix: false,
        allowOverwrite: false,
        multipart: buffer.length > 5000000,
      })
      state = 'created'
    }
    step = 'verify'
    const saved = await get(pathname, { access: 'private', useCache: false })
    if (saved?.statusCode !== 200) throw Error()
    const bytes = Buffer.from(await new Response(saved.stream).arrayBuffer())
    const restored = unpack(bytes, key)
    if (!restored.at.startsWith(today)) throw Error()
    step = 'rotate'
    const old = previous.filter((p) => p.pathname !== pathname).slice(6)
    if (old.length) await del(old.map((p) => p.url))
    return res
      .status(200)
      .json({ state, day: today, verified: true, photos: restored.photos.length, bytes: bytes.length })
  } catch {
    console.error('BarterBot archive failed at ' + step)
    return res.status(503).json({ state: 'failed', step })
  }
}
