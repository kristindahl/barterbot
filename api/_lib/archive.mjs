import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'
import { sha } from './worker.mjs'
export const limit = 100_000_000
export const site = 'https://project-ref.invalid/storage/v1/object/public/market/'
export const pathOK = (p) => /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(p)
function verify(data) {
  if (
    data?.format !== 1 ||
    !Array.isArray(data.identities) ||
    !Array.isArray(data.photos) ||
    !Number.isFinite(Date.parse(data.at))
  )
    throw Error('Format')
  for (const t of [
    'members',
    'rooms',
    'reads',
    'reviews',
    'reports',
    'watch_hits',
    'drafts',
    'history',
    'jobs',
    'usage',
  ]) {
    if (!Array.isArray(data.tables['bb_' + t])) throw Error('Table')
  }
  const paths = new Set()
  for (const p of data.photos) {
    if (!pathOK(p.path) || paths.has(p.path)) throw Error('Path')
    paths.add(p.path)
    const bytes = Buffer.from(p.bytes, 'base64')
    if (bytes.length !== Number(p.size) || !bytes.length || sha(bytes) !== p.sha256) throw Error('Image')
  }
  for (const m of data.tables.bb_members) {
    const images = [
      m.profile.avatar,
      ...(m.profile.portfolio || []),
      ...m.profile.mine.flatMap((p) => p.photos),
    ]
    for (const image of images)
      if (image && (!image.startsWith(site) || !paths.has(image.slice(site.length))))
        throw Error('Missing upload')
  }
  return data
}
export function seal(data, key) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), iv)
  const payload = gzipSync(JSON.stringify(verify(data)))
  const result = Buffer.concat([iv, cipher.update(payload), cipher.final(), cipher.getAuthTag()])
  if (result.length > limit) throw Error('Too large')
  return result
}
export function unpack(buffer, key) {
  const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), buffer.subarray(0, 12))
  decipher.setAuthTag(buffer.subarray(-16))
  const zipped = Buffer.concat([decipher.update(buffer.subarray(12, -16)), decipher.final()])
  return verify(JSON.parse(gunzipSync(zipped, { maxOutputLength: limit * 2 }).toString()))
}
