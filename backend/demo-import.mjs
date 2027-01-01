// Owner-only maintenance. This module does not run agents or call inference.
import { validate, username, profileFor, photoPath } from '../public/demo-format.js'
export class Problem extends Error {}
const requireOK = (ok, message) => {
  if (!ok) throw new Problem(message)
}
export async function digest(input) {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (v) =>
    v.toString(16).padStart(2, '0'),
  ).join('')
}
export function importer(db, operator, readPhoto) {
  const admin = db.auth.admin
  const bucket = db.storage.from('market')
  async function authorize(jwt) {
    if (!operator || !jwt) return false
    const { data, error } = await db.auth.getUser(jwt)
    return !error && !!data?.user?.id && (await digest(data.user.id)) === operator
  }
  async function readMembers(names) {
    const { data, error } = await db.from('bb_members').select('id,handle,profile->demo').in('handle', names)
    requireOK(!error && Array.isArray(data), 'Cannot check existing usernames. No changes requested.')
    return new Map(data.map((m) => [m.handle, m]))
  }
  // Recheck the server-managed flag AND the original Auth metadata, even after preview.
  async function verify(member, batch, handle, stamp) {
    requireOK(member.demo === true, 'Username already in use. Choose another batch name.')
    const { data, error } = await admin.getUserById(member.id)
    const mark = data?.user?.app_metadata?.market_demo
    requireOK(
      !error && mark?.batch === batch && mark?.handle === handle && mark?.stamp === stamp,
      'Account conflict. Use the original file or a fresh batch name.',
    )
  }
  async function erase(id) {
    for (let i = 0; i < 26; i++) {
      const { data, error } = await bucket.list(id, { limit: 100 })
      requireOK(!error && data, 'Cannot read demo photos. Retry removal.')
      if (!data.length) {
        const removed = await admin.deleteUser(id)
        requireOK(!removed.error, 'Could not remove the test login. Retry removal.')
        return
      }
      requireOK(
        data.every((x) => /^[0-9a-f-]{36}\.jpg$/.test(x.name)),
        'Unexpected file in account. Check storage manually.',
      )
      const res = await bucket.remove(data.map((f) => id + '/' + f.name))
      requireOK(!res.error, 'Could not remove demo photos. Retry removal.')
    }
    throw new Problem('Too many files. Review this account manually.')
  }
  async function apply(d) {
    if (d.action === 'access') return { ok: true }
    const { batch, owners } = d.file || {}
    try {
      validate(d.file)
    } catch (e) {
      throw new Problem(e.message)
    }
    const stamp = await digest(JSON.stringify(d.file))
    const names = owners.map((o) => username(batch, o))
    if (d.action === 'preview') {
      const members = await readMembers(names)
      for (const [name, m] of members) await verify(m, batch, name, stamp)
      return { existing: [...members.keys()], stamp }
    }
    requireOK(
      d.stamp === stamp && Number.isInteger(d.index) && d.index >= 0 && d.index < names.length,
      'Review the file again.',
    )
    const handle = names[d.index],
      o = owners[d.index],
      member = (await readMembers([handle])).get(handle)
    if (member) await verify(member, batch, handle, stamp)
    if (d.action === 'remove') {
      requireOK(d.confirm === 'REMOVE ' + batch, 'Confirm removal with the batch name.')
      if (member) await erase(member.id)
      return { status: member ? 'removed' : 'absent' }
    }
    requireOK(d.action === 'create' && d.confirm === 'IMPORT ' + batch, 'Confirm import with the batch name.')
    if (member) return { status: 'existing' }
    requireOK(
      typeof d.password === 'string' && /^[a-f0-9]{48}$/.test(d.password),
      'Generate fresh demo logins.',
    )
    const images = await Promise.all(o.listings.map((p) => readPhoto(photoPath(p.item))))
    const marker = { batch, handle, stamp }
    const { data, error } = await admin.createUser({
      email: crypto.randomUUID() + '@accounts.barterbot.invalid',
      password: d.password,
      email_confirm: true,
      app_metadata: { market_demo: marker },
    })
    requireOK(!error && data?.user?.id, 'Cannot create this test login. Check the batch and retry.')
    const id = data.user.id
    try {
      const urls = []
      for (const image of images) {
        const key = id + '/' + crypto.randomUUID() + '.jpg'
        const result = await bucket.upload(key, image, { contentType: 'image/jpeg', upsert: false })
        requireOK(!result.error, 'Photo upload failed.')
        urls.push(bucket.getPublicUrl(key).data.publicUrl)
      }
      const profile = profileFor(o, urls)
      const created = await db.from('bb_members').insert({ id, handle, profile })
      requireOK(!created.error, 'Could not save this account. Review the file again.')
      return { status: 'created' }
    } catch (e) {
      // A lost insert response is ambiguous. Never delete an account that may now be live.
      const stored = await readMembers([handle])
      if (stored.get(handle)?.id === id) return { status: 'created' }
      await erase(id)
      throw e
    }
  }
  return async (jwt, d) => {
    requireOK(await authorize(jwt), 'Sign in with the marketplace operator account.')
    return apply(d)
  }
}
