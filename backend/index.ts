import { createClient } from 'npm:@supabase/supabase-js@2.89.0'
import {
  places,
  windows,
  categories,
  service,
  miles,
  styles,
  voices,
  localGap,
  pricePoints,
  supportedFit,
  requirementCheck,
  affinity,
  mismatch,
  wishMatch,
  hasContact,
  skipSuggestion,
} from './matching.js'
import { pairs, packet, outcome, partnerPair, sameSitePair } from './away.js'
const url = Deno.env.get('SUPABASE_URL')!,
  key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const options = { auth: { autoRefreshToken: false, persistSession: false } }
const db = createClient(url, key, options)
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization,content-type',
  'Cache-Control': 'no-store',
}
const reply = (v: any, s = 200) => Response.json(v, { status: s, headers: cors })
function requireThat(ok: any, message = 'Check the details and try again.', status = 400) {
  if (!ok) throw reply({ error: message }, status)
}
function str(v: any, len = 180, required = false) {
  const s = v ?? ''
  requireThat(typeof s === 'string' && s.length <= len && (!required || s.trim()))
  return s.trim()
}
function num(v: any, max = 999999, min = 0) {
  requireThat(Number.isInteger(+v) && +v >= min && +v <= max)
  return +v
}
function uuid(x: any) {
  return (
    typeof x === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x)
  )
}
const day = () => new Date().toISOString().slice(0, 10)
async function limit(k: string, cap: number) {
  const { data } = await db.rpc('bb_limit', { k, cap })
  requireThat(data, 'Free usage limit reached. Please try again later.', 429)
}
const bucket = db.storage.from('market')
// Only this projection can publish feedback. Keep raw rows out of user-facing reads.
async function reputations(ids: string[], details = false): Promise<Record<string, any>> {
  const owners = [...new Set(ids.filter(Boolean))]
  if (!owners.length) return {}
  const { data, error } = await db.rpc('bb_reputation', { owners, details })
  requireThat(!error && data, 'Unable to read ratings.', 503)
  return data as Record<string, any>
}
async function reputation(owner: string, legacy = false) {
  const result = (await reputations([owner], true))[owner]
  requireThat(result, 'Member unavailable.', 404)
  return reply(legacy ? result.reviews : result)
}
const reviewTags = ['As described', 'On time', 'Great communication', 'Would trade again']
function agentMemory(memory: any) {
  if (!memory) return {}
  requireThat(
    Array.isArray(memory.skip) &&
      memory.skip.length <= 30 &&
      Array.isArray(memory.less) &&
      memory.less.length <= categories.length &&
      memory.less.every((s: any) => categories.includes(s)),
  )
  const skip = memory.skip.map((p: any) => {
    requireThat(uuid(p?.id))
    return { id: p.id, title: str(p.title, 120, true) }
  })
  const rules = memory.patterns ?? []
  requireThat(Array.isArray(rules) && rules.length <= 20)
  const patterns = rules.map((rule: any) => {
    requireThat(categories.includes(rule?.cat) && typeof rule.prefer === 'boolean')
    return { title: str(rule.title, 70, true), cat: rule.cat, prefer: rule.prefer }
  })
  const less = [...new Set(memory.less)]
  const below = memory.below == null ? undefined : num(memory.below, 1000, 1)
  return skip.length || less.length || below || patterns.length
    ? { memory: { skip, less, ...(patterns.length ? { patterns } : {}), ...(below ? { below } : {}) } }
    : {}
}
function agentSettings(raw: any) {
  if (!raw) return
  requireThat(
    styles.includes(raw.style) &&
      (raw.voice == null || voices.includes(raw.voice)) &&
      Array.isArray(raw.wishlist) &&
      raw.wishlist.length <= 12,
    'Choose a style and up to 12 wishlist entries.',
  )
  const wishlist = [...new Set(raw.wishlist.map((term: unknown) => str(term, 50, true)))]
  const details = raw.wishDetails ?? []
  requireThat(Array.isArray(details) && details.length <= 12)
  const wishDetails = wishlist.flatMap((term) => {
    const rule = details.find((r: any) => r?.term === term)
    if (!rule) return []
    requireThat(
      Array.isArray(rule.alternatives) &&
        rule.alternatives.length <= 4 &&
        ['', 'Fair', 'Good', 'Excellent', 'Like new', 'New'].includes(rule.condition),
    )
    return [
      {
        term,
        brand: str(rule.brand, 40),
        size: str(rule.size, 32),
        condition: rule.condition,
        alternatives: [...new Set(rule.alternatives.map((v: unknown) => str(v, 50, true)))],
      },
    ]
  })
  return {
    ...agentMemory(raw.memory),
    ...(wishDetails.length ? { wishDetails } : {}),
    name: str(raw.name, 28, true),
    style: raw.style,
    ...(raw.voice ? { voice: raw.voice } : {}),
    wishlist,
    ...(raw.preferRated === true ? { preferRated: true } : {}),
    ...(raw.away === true && raw.askDetails === true ? { askDetails: true } : {}),
    ...(raw.away === true && raw.receiveDetails === true ? { receiveDetails: true } : {}),
    ...(raw.away === true ? { away: true } : {}),
    ...(raw.away === true && raw.awayLittle === true ? { awayLittle: true } : {}),
    ...(raw.away === true && raw.awayBarter === false ? { awayBarter: false } : {}),
    ...(raw.away === true && raw.awayPartner === true ? { awayPartner: true } : {}),
    ...(raw.away === true && raw.cash === true && raw.awayCash === true ? { awayCash: true } : {}),
    watch: raw.watch === true && wishlist.length > 0,
    cash: raw.cash === true,
    cap: raw.cash === true ? num(raw.cap, 1000, 1) : 0,
  }
}
function profile(p: any, id: string) {
  const images = (list: any[]) => {
    requireThat(
      Array.isArray(list) &&
        list.length <= 6 &&
        list.every(
          (s) =>
            typeof s === 'string' &&
            s.startsWith(url + '/storage/v1/object/public/market/' + id + '/') &&
            uuid(
              s
                .split('/')
                .at(-1)
                ?.replace(/\.jpg$/, ''),
            ) &&
            s.split('/').length === 10,
        ),
    )
    return list
  }
  requireThat(
    typeof p.area === 'string' &&
      Object.hasOwn(places, p.area) &&
      Array.isArray(p.mine) &&
      p.mine.length <= 24 &&
      new Set(p.mine.map((x: any) => x.id)).size === p.mine.length,
    'Choose a neighborhood and keep up to 24 listings.',
  )
  const mine = p.mine.map((x: any) => {
    requireThat(
      uuid(x.id) &&
        categories.includes(x.cat) &&
        x.photos?.length &&
        ['Remote', 'In person', 'Local pickup', 'Local delivery', 'Meet nearby'].includes(x.method),
    )
    requireThat(!x.mode || ['Trade only', 'Cash only', 'Trade or cash'].includes(x.mode))
    requireThat(
      !x.mode || x.mode === 'Trade only' || (!service(x) && x.method !== 'Remote'),
      'Cash is available for local merchandise only.',
    )
    if (x.site === 'littleagain')
      requireThat(
        x.cat === 'Baby & kids' && x.mode === 'Trade only' && x.method !== 'Remote',
        'Little Again accepts local children’s swaps only.',
      )
    const value = x.mode === 'Cash only' ? num(x.price, 999999, 1) : num(x.value, 999999, 1)
    return {
      id: x.id,
      ...(x.site === 'littleagain' ? { site: 'littleagain' } : {}),
      owner: 0,
      cat: x.cat,
      mode: x.mode || 'Trade only',
      price: x.mode && x.mode !== 'Trade only' ? num(x.price, 999999, 1) : null,
      method: x.method,
      hidden: !!x.hidden,
      title: str(x.title, 70, true),
      value,
      floor: num(x.floor, value),
      want: str(x.want, 120) || 'Open to offers',
      photos: images(x.photos),
      desc: str(x.desc, 2400, true),
      ...(service(x)
        ? {
            specialty: str(x.specialty),
            experience: num(x.experience, 100),
            turnaround: str(x.turnaround),
            revisions: num(x.revisions, 100),
            url: str(x.url, 500),
          }
        : { condition: str(x.condition), brand: str(x.brand), kind: str(x.kind), size: str(x.size) }),
    }
  })
  return {
    name: str(p.name, 60, true),
    bio: str(p.bio, 1400),
    portfolio: images(p.portfolio),
    url: str(p.url, 500),
    area: p.area,
    mine,
    hours: windows.includes(p.hours) ? p.hours : 'Flexible',
    radius: num(p.radius, 500, 1),
    priority: str(p.priority),
    services: !!p.services,
    loops: !!p.loops,
    wishes: p.wishes.filter(uuid).slice(-300),
  }
}
// Provider details are a private suggestion, never a source of public listing fields.
function signInIdentity(actor: any) {
  return actor?.identities?.find((entry: any) =>
    ['google', 'facebook', 'x', 'twitter'].includes(entry.provider),
  )
}
function needsReview(member: any) {
  return (
    !member.profile.reviewed &&
    member.profile.name === member.handle &&
    member.handle === 'member_' + member.id.replaceAll('-', '').slice(0, 14)
  )
}
function privateIdentity(actor: any, member: any, members: any[]) {
  const source = signInIdentity(actor)
  if (!source) return
  const identity = {
    provider: source.provider === 'google' ? 'Google' : source.provider === 'facebook' ? 'Facebook' : 'X',
    email: actor.email || '',
  }
  if (!needsReview(member)) return identity
  const info = source.identity_data || {}
  const value = [info.full_name, info.name].find((v) => typeof v === 'string' && v.trim() && !v.includes('@'))
  const name = (value || '').trim().replace(/\s+/g, ' ').slice(0, 60)
  const base = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[^a-z]+|_+$/g, '')
    .slice(0, 24)
    .replace(/_+$/, '')
  const stem = base.length >= 3 ? base : base ? base + '_trades' : 'trader'
  const used = new Set(members.map((m) => m.handle))
  let handle = stem
  for (let n = 2; used.has(handle); n++) {
    const suffix = '_' + n
    handle = stem.slice(0, 24 - suffix.length).replace(/_+$/, '') + suffix
  }
  return {
    ...identity,
    draft: { name, handle, photo: identity.provider !== 'X' && !!(info.avatar_url || info.picture) },
  }
}

// Only read the signed-in provider's image. Do not give other members the provider URL.
async function portrait(source: any) {
  requireThat(['google', 'facebook'].includes(source.provider), 'Upload a profile photo instead.')
  const info = source.identity_data || {}
  let location = new URL(info.avatar_url || info.picture)
  const signal = AbortSignal.timeout(6000)
  for (let hop = 0; hop < 3; hop++) {
    const host = location.hostname
    const trusted =
      source.provider === 'google'
        ? /^lh[0-9]+\.googleusercontent\.com$/.test(host)
        : ['platform-lookaside.fbsbx.com', 'graph.facebook.com'].includes(host) || host.endsWith('.fbcdn.net')
    requireThat(
      trusted && location.protocol === 'https:' && !location.port && !location.username && !location.password,
    )
    const res = await fetch(location, { redirect: 'manual', signal })
    if (res.status >= 300 && res.status < 400 && res.headers.has('location')) {
      await res.body?.cancel()
      location = new URL(res.headers.get('location')!, location)
      continue
    }
    const type = res.headers.get('content-type')?.split(';')[0] || ''
    requireThat(res.ok && res.body && ['image/jpeg', 'image/png', 'image/webp'].includes(type))
    const chunks: string[] = []
    let size = 0
    for await (const bytes of res.body!) {
      size += bytes.length
      requireThat(size <= 2_000_000)
      for (let i = 0; i < bytes.length; i += 8192)
        chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)))
    }
    return reply({ photo: 'data:' + type + ';base64,' + btoa(chunks.join('')) })
  }
  throw reply({ error: 'Photo unavailable.' }, 400)
}

async function auth(d: any, req: Request) {
  const handle = str(d.handle, 24, true).toLowerCase()
  requireThat(
    /^[a-z][a-z0-9_]{2,23}$/.test(handle),
    'Use 3–24 letters, digits or underscores. Start with a letter.',
  )
  const password = d.password
  requireThat(
    typeof password === 'string' && password.length >= 10 && new TextEncoder().encode(password).length <= 72,
    'Use a password between 10 and 72 bytes.',
  )
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown'
  await limit('login:' + ip + ':' + new Date().toISOString().slice(0, 13), 50)
  let { data: member } = await db.from('bb_members').select('id').eq('handle', handle).maybeSingle()
  if (d.action === 'register') {
    requireThat(!member, 'That username is taken.')
    await limit('join:' + ip + ':' + day(), 12)
    requireThat(typeof d.area === 'string' && Object.hasOwn(places, d.area))
    const { data, error } = await db.auth.admin.createUser({
      email: crypto.randomUUID() + '@accounts.barterbot.invalid',
      email_confirm: true,
      password,
    })
    requireThat(!error && data.user, 'Could not create this account. Please try again.')
    const id = data.user!.id
    const { error: err } = await db.from('bb_members').insert({
      id,
      handle,
      profile: {
        name: handle,
        bio: '',
        portfolio: [],
        url: '',
        area: d.area,
        mine: [],
        hours: 'Flexible',
        radius: 25,
        services: true,
        loops: true,
        priority: 'Closest value',
        wishes: [],
      },
    })
    if (err) {
      await db.auth.admin.deleteUser(id)
      throw reply({ error: 'Username unavailable.' }, 409)
    }
    member = { id }
  }
  const denied = 'Incorrect username or password.'
  requireThat(member, denied)
  const {
    data: { user },
  } = await db.auth.admin.getUserById(member!.id)
  const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, options)
  const { data } = await client.auth.signInWithPassword({ email: user!.email!, password })
  requireThat(data.session, denied)
  return reply({ token: data.session!.access_token, refresh: data.session!.refresh_token })
}
const lifetime = 48 * 60 * 60 * 1000
const until = (r: any) => (r.status === 'Awaiting approval' ? r.time + lifetime : null)
const clientIP = (req: Request) => req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown'
async function digest(code: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code.trim().toLowerCase()))
  return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('')
}
async function recover(d: any, req: Request) {
  await limit('recover:' + day() + ':' + clientIP(req), 12)
  const msg = 'Check your username and unused recovery code.'
  const handle = str(d.handle, 24, true).toLowerCase()
  const password = str(d.password, 72, true)
  requireThat(
    password.length >= 10 && new TextEncoder().encode(password).length <= 72 && password === d.password,
    'Use 10–72 bytes without leading or trailing spaces.',
  )
  requireThat(uuid(str(d.code, 40, true).toLowerCase()), msg)
  const result = await db.from('bb_members').select('id').eq('handle', handle).maybeSingle()
  requireThat(result.data, msg)
  const member = result.data!.id
  const hash = await digest(d.code)
  const claimed = await db
    .from('bb_recovery')
    .delete()
    .eq('member', member)
    .eq('digest', hash)
    .select('member')
    .maybeSingle()
  requireThat(claimed.data, msg)
  const { error } = await db.auth.admin.updateUserById(member, { password })
  if (error) {
    await db.from('bb_recovery').insert({ member, digest: hash })
    throw reply({ error: 'Password reset failed. Try a different password.' }, 400)
  }
  return reply({ ok: true })
}
// Keep the list private. Changing the member revision also invalidates in-flight job snapshots.
function disconnected(members: any[]) {
  return members.some((m) => members.some((other) => m.profile.blocked?.includes(other.id)))
}
async function restrictions(who: string, participants?: string[]) {
  const query = db.from('bb_members').select('id,profile->blocked')
  const { data, error } = await (participants
    ? query.in('id', [...new Set([who, ...participants.filter(uuid)])])
    : query)
  requireThat(!error && data, 'Could not check contact settings.', 503)
  const mine = data!.find((m) => m.id === who)?.blocked || []
  const denied = new Set([...mine, ...data!.filter((m) => m.blocked?.includes(who)).map((m) => m.id)])
  return {
    mine,
    denied,
    locked: (ids: string[]) =>
      ids.some((p) => denied.has(p) || data!.some((m) => ids.includes(m.id) && m.blocked?.includes(p))),
  }
}
async function contactSettings(id: string, d: any) {
  const { data: self, error } = await db
    .from('bb_members')
    .select('id,profile,revision')
    .eq('id', id)
    .maybeSingle()
  requireThat(self && !error, 'Sign in again.', 401)
  const ids: string[] = self.profile.blocked || []
  if (d.action === 'blocks') {
    if (!ids.length) return reply([])
    const names = await db.from('bb_members').select('id,handle').in('id', ids)
    requireThat(!names.error, 'Unable to load blocked members.', 503)
    return reply(
      ids.map((owner) => ({
        owner,
        handle: names.data?.find((m) => m.id === owner)?.handle || 'Deleted member',
      })),
    )
  }
  let owner = d.owner
  if (d.token) {
    requireThat(uuid(d.token) && d.action === 'block')
    const room = await db
      .from('bb_rooms')
      .select('participants')
      .eq('id', d.token)
      .contains('participants', [id])
      .maybeSingle()
    requireThat(room.data && !room.error, 'Room unavailable.', 403)
    owner = room.data!.participants[num(d.subject, room.data!.participants.length - 1)]
  }
  requireThat(uuid(owner) && owner !== id, 'Select another member.')
  const block = d.action === 'block'
  if (ids.includes(owner) === block) return reply({ ok: true })
  await limit('contacts:' + day() + ':' + id, 100)
  if (block) {
    requireThat(ids.length < 250, 'Contact support for help managing your block list.')
    const target = await db.from('bb_members').select('id').eq('id', owner).maybeSingle()
    requireThat(target.data && !target.error, 'Member unavailable.', 404)
  }
  const blocked = block ? [...ids, owner] : ids.filter((x) => x !== owner)
  const changed = await db
    .from('bb_members')
    .update({ profile: { ...self.profile, blocked }, revision: self.revision + 1 })
    .eq('id', id)
    .eq('revision', self.revision)
    .select('id')
    .maybeSingle()
  requireThat(changed.data && !changed.error, 'Account changed. Reload and try again.', 409)
  return reply({ ok: true })
}
async function report(
  d: any,
  reporter: string | null,
  subject: string | null,
  conversation: string | null = null,
  listing: string | null = null,
) {
  const details = str(d.details, 1200, true)
  const contact = str(d.contact, 254)
  requireThat(!contact || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact), 'Check your reply email.')
  const reason = str(d.reason, 50, true)
  requireThat(
    ['Spam', 'Safety', 'Misleading listing', 'Harassment', 'Review', 'Other', 'Privacy', 'Support'].includes(
      reason,
    ),
  )
  const { error } = await db
    .from('bb_reports')
    .insert({ reporter, subject, conversation, listing, reason, details, contact: contact || null })
  requireThat(!error, 'Could not save your report.', 503)
  return reply({ ok: true })
}
async function authorizeWorker(purpose: string, jwt: string) {
  requireThat(/^[a-f0-9]{64}$/.test(jwt || ''), 'Unauthorized', 401)
  const auth = await db
    .from('bb_workers')
    .select('purpose')
    .eq('purpose', purpose)
    .eq('fingerprint', await digest(jwt))
    .maybeSingle()
  requireThat(auth.data, 'Unauthorized', 401)
}
// Questions use ordinary participant-only conversations, never offers or reservations.
const detailPrompts: Record<string, string> = {
  size: 'What size is it? Please include the label, for example 4T or Medium.',
  dimensions: 'What are its measurements? Please include units and the direction, like 45 inches wide.',
  'age range': 'What age range is on the label? Please include months or years.',
  compatibility: 'Which model or connector does it fit? Please include the exact name or number.',
  condition: 'How would you rate its condition? Choose Fair, Good, Excellent or Like new.',
}
function questionState(r: any) {
  if (!r.detailPair) return
  if (r.closed) return 'Closed'
  return r.detailState === 'Waiting for details' && Date.now() >= r.until ? 'Expired' : r.detailState
}
async function questionRows(keys: string[]) {
  const found = new Map()
  for (let start = 0; start < keys.length; start += 30) {
    const { data, error } = await db
      .from('bb_rooms')
      .select('id,participants,room')
      .in('room->>detailPair', keys.slice(start, start + 30))
    requireThat(!error, 'Could not check listing questions.', 503)
    for (const row of data || []) found.set(row.room.detailPair, row)
  }
  return found
}
function currentQuestion(entries: any[], row: any) {
  return (
    entries.length === 2 &&
    entries.every(
      ({ m, p }, i) =>
        m?.id === row.participants[i] &&
        m?.revision === row.room.detailVersions[i] &&
        p?.id === row.room.detailItems[i] &&
        !p.hidden &&
        m.profile.agent?.[i ? 'receiveDetails' : 'askDetails'] === true,
    ) &&
    (sameSitePair(entries) || partnerPair(entries))
  )
}
// A dedicated answer is evaluated locally. The private thread never goes into inference.
function answerItem(item: any, field: string, answer: string) {
  const text = answer.trim()
  if (
    !text ||
    /\b(?:maybe|probably|guess|about|unsure|unknown|think|not sure|don.t know|not certain|roughly|approximately|either)\b|\?/i.test(
      text,
    )
  )
    return null
  if (field === 'condition') {
    const condition = text.match(
      /^(?:(?:it.s|it is|in)\s+)?(?:in\s+)?(like new|excellent|good|fair|poor|new)(?: condition)?[.!]?$/i,
    )?.[1]
    return condition ? { ...item, condition } : null
  }
  if (field === 'size') {
    const size = text.match(
      /^(?:(?:it['’]s|it is)\s+)?(?:a\s+)?(?:size\s+)?(extra small|small|medium|large|extra large|x{0,3}[sml]|\d{1,2}(?:\.\d+)?t?)[.!]?$/i,
    )?.[1]
    return size ? { ...item, size } : null
  }
  if (field === 'age range' && /^\d{1,2}\+$/.test(text)) return { ...item, size: text }
  if (
    field === 'dimensions' &&
    (/\b(?:or|between|not|under|over)\b/i.test(text) || /\d\s*[-–]\s*\d/.test(text))
  )
    return null
  return { ...item, desc: item.desc + ' · ' + text }
}
function detailResult(entries: any[], row: any, answer: string) {
  const incoming = answerItem(entries[1].p, row.room.detailField, answer)
  if (!incoming) return null
  const requirement = requirementCheck(entries[0].p.want, incoming)
  if (!requirement || requirement.state === 'unconfirmed') return null
  // Keep the signed-off catalog listing intact for cross-site checks. Only forward
  // normalized size and condition values, never the conversation or free text.
  const field = row.room.detailField
  const confirmed = ['size', 'condition'].includes(field) ? { [field]: incoming[field] } : undefined
  return { incoming, requirement: confirmed ? { ...requirement, confirmed } : requirement }
}
function resumeQuestion(entries: any[], row: any) {
  if (questionState(row.room) !== 'Ready to resume' || !currentQuestion(entries, row)) return false
  const msg = row.room.messages.find((m: any) => m.detailReply && m.seat === 1 && m.confirmed)
  const fact = msg && detailResult(entries, row, msg.text)
  if (!fact) return false
  entries[0].clarified = fact
  return true
}
async function askQuestion(candidate: any, field: string) {
  const entries = candidate.entries,
    source = entries[0].m,
    target = entries[1].p
  const now = Date.now()
  const proposed = {
    version: 1,
    time: now,
    lastActor: 0,
    event: 'message',
    status: 'Conversation',
    window: null,
    approved: [],
    received: [],
    ids: [target.id],
    names: entries.map(({ m }: any) => m.profile.name + ' (@' + m.handle + ')'),
    items: [
      {
        title: target.title,
        cat: target.cat,
        method: target.method,
        value: '$' + target.value,
        photo: target.photos[0],
        detail: [target.size, target.condition, target.desc].filter(Boolean).join(' · '),
      },
    ],
    detailPair: candidate.key,
    detailItems: entries.map(({ p }: any) => p.id),
    detailVersions: entries.map(({ m }: any) => m.revision),
    detailState: 'Waiting for details',
    detailField: field,
    until: now + 72 * 3600000,
    messages: [
      {
        agent: true,
        seat: 0,
        time: now,
        text:
          'Hi! I’m checking whether “' + target.title + '” could work for a swap. ' + detailPrompts[field],
      },
    ],
  }
  const { error } = await db.rpc('bb_commit', {
    changes: null,
    versions: Object.fromEntries(entries.map(({ m }: any) => [m.id, m.revision])),
    actor: source.id,
    proposed,
    people: entries.map(({ m }: any) => m.id),
  })
  if (error && !/detail_|outdated|held/.test(error.message))
    throw reply({ error: 'Unable to open a question.' }, 503)
}
async function prepareQuestions(shortlist: any[]) {
  const existing = await questionRows(shortlist.map((c) => c.key))
  const ready = [],
    regular = []
  let remaining = 8
  for (const c of shortlist) {
    const entries = c.entries.map((e: any) => ({ ...e }))
    const checks = entries.map(({ p }: any, i: number) => requirementCheck(p.want, entries[1 - i].p))
    const missing = checks.findIndex((v: any) => v?.state === 'unconfirmed')
    const row = existing.get(c.key)
    if (row) {
      if (entries[0].m.id !== row.participants[0]) entries.reverse()
      if (resumeQuestion(entries, row)) ready.push({ ...c, entries })
      else if (questionState(row.room) === 'Closed' && missing < 0) regular.push(c)
      continue
    }
    if (
      missing < 0 ||
      checks.some((v: any) => v?.state === 'conflict') ||
      checks.every((v: any) => v?.state === 'unconfirmed')
    ) {
      regular.push(c)
      continue
    }
    if (missing === 1) entries.reverse()
    const [asker, owner] = entries
    const permitted = asker.m.profile.agent.askDetails && owner.m.profile.agent.receiveDetails
    if (
      !permitted ||
      !entries.every(
        ({ p }: any, i: number) => p.want === 'Open to offers' || affinity(p.want, entries[1 - i].p) > 0,
      )
    ) {
      regular.push(c)
      continue
    }
    if (remaining-- > 0) await askQuestion({ ...c, entries }, checks[missing].field)
  }
  return ready.concat(regular)
}
async function answerQuestion(r: any, participants: string[], seat: number, d: any) {
  requireThat(
    r.detailPair && questionState(r) === 'Waiting for details',
    'This question is no longer waiting for an answer.',
    409,
  )
  if (d.action === 'stopQuestion') {
    r.detailState = 'Closed'
    return
  }
  requireThat(seat === 1, 'Only the listing owner can answer this question.', 403)
  const { data, error } = await db.from('bb_members').select().in('id', participants)
  requireThat(!error && data, 'Could not check permissions.', 503)
  const entries = participants.map((id, i) => {
    const m = data!.find((m) => m.id === id)
    return { m, p: m?.profile.mine.find((p: any) => p.id === r.detailItems[i]) }
  })
  const row = { room: r, participants }
  requireThat(currentQuestion(entries, row), 'Listing or permissions changed.', 409)
  const text = str(d.text, 160, true),
    fact = detailResult(entries, row, text)
  r.messages.push({ seat: 1, detailReply: true, confirmed: !!fact, time: Date.now(), text })
  if (fact) r.detailState = 'Ready to resume'
  else if (!r.followed) {
    r.followed = true
    r.messages.push({
      seat: 0,
      agent: true,
      time: Date.now(),
      text: 'Thanks! I still need one detail. ' + detailPrompts[r.detailField],
    })
  } else r.detailState = 'Closed'
}

async function worker(d: any, jwt: string) {
  const purpose =
    d.action === 'settle' && d.family === true ? 'family' : d.action === 'snapshot' ? 'backup' : 'away'
  await authorizeWorker(purpose, jwt)
  if (d.action === 'settle') {
    requireThat(uuid(d.ticket) && Number.isSafeInteger(d.cost) && d.cost >= 0)
    const { data, error } = await db.rpc('bb_settle', { ref: d.ticket, cost: d.cost })
    requireThat(!error, 'Unable to record usage.', 503)
    return reply({ settled: data })
  }
  if (purpose === 'backup') {
    const { data, error } = await db.rpc('bb_snapshot')
    requireThat(!error && data, 'Snapshot unavailable', 503)
    return reply(data)
  }
  // A signed operator can compare the same demo-only scenario with and without
  // a hypothetical preference. It never claims a member job or writes a draft.
  if (d.action === 'demoComparison') {
    const { data, error } = await db.from('bb_members').select('id,profile').eq('profile->>demo', 'true')
    requireThat(!error && data, 'Unable to load demo listings.', 503)
    const minimum = d.minimum === true
    const titles = minimum
      ? ['Cotton basics · 6–9 months', 'Wooden shape sorter']
      : ['Denim jacket · medium', 'Vinyl starter collection']
    const difference = minimum ? 15 : 30
    const examples = titles.map((title, i) => {
      const member = data!.find(
        (m) => m.profile.demo === true && m.profile.mine.some((p: any) => p.title === title && !p.hidden),
      )
      requireThat(member, 'Demo unavailable.', 409)
      const profile = structuredClone(member!.profile)
      const item = profile.mine.find((p: any) => p.title === title && !p.hidden)
      requireThat(
        item.value === (minimum ? 25 : 50) &&
          profile.agent.awayCash &&
          profile.agent.away &&
          profile.agent.cash,
        'Check demo settings.',
        409,
      )
      // Change only copies. The second scenario requires cash to meet the toy owner's minimum.
      if (i === 1) {
        item.value += difference
        if (minimum) item.floor = 30
      }
      profile.mine = [item]
      return { id: member!.id, profile }
    })
    const options = () => pairs(examples, new Set(), new Set())[0]
    const first = options()
    requireThat(first, 'Demo unavailable.', 409)
    const ticket = crypto.randomUUID()
    const control = packet(first, ticket)
    examples[0].profile.agent.memory = { ...examples[0].profile.agent.memory, below: difference }
    const second = options()
    requireThat(
      Math.abs(control.gap || 0) === difference &&
        (minimum ? !second && control.swapAllowed === false : !!second),
      'No cash comparison available.',
      409,
    )
    const learned = second ? packet(second, crypto.randomUUID()) : null
    requireThat(!learned?.gap, 'Unable to apply preference.', 409)
    await limit((minimum ? 'demo-minimum:' : 'demo-comparison:') + day(), 1)
    const reserve = await db.rpc('bb_book', { ref: control.job, away: true })
    requireThat(!reserve.error && reserve.data, 'Budget paused.', 429)
    if (!learned) return reply({ comparison: [control], filtered: true })
    const other = await db.rpc('bb_book', { ref: learned.job, away: true })
    if (other.error || !other.data) {
      await db.rpc('bb_settle', { ref: control.job, cost: 0 })
      throw reply({ error: 'Budget paused.' }, 429)
    }
    return reply({ comparison: [control, learned] })
  }
  if (d.action === 'exercise') {
    if (d.dialogue === true) {
      // At most three operator-only test suites per UTC day, with the normal background holds.
      await limit('dialogue-suite:' + day(), 3)
      const tickets: string[] = []
      try {
        for (let i = 0; i < 3; i++) {
          const ref = crypto.randomUUID()
          const { data, error } = await db.rpc('bb_book', { ref, away: true })
          requireThat(!error && data, 'Budget paused.', 429)
          tickets.push(ref)
        }
        return reply({ tickets })
      } catch (error) {
        for (const ref of tickets) await db.rpc('bb_settle', { ref, cost: 0 })
        throw error
      }
    }
    await limit('meter-exercise:' + day(), 1)
    const ticket = crypto.randomUUID()
    const { data, error } = await db.rpc('bb_book', { ref: ticket, away: true })
    requireThat(!error && data, 'Budget paused.', 429)
    return reply({ ticket })
  }
  if (d.action === 'finish' || d.action === 'partnerTurn') {
    requireThat(uuid(d.job))
    let result = null
    if (d.turns || d.action === 'partnerTurn') {
      const { data: j } = await db
        .from('bb_jobs')
        .select()
        .eq('id', d.job)
        .eq('state', 'working')
        .maybeSingle()
      requireThat(j, 'Expired', 409)
      const owners = [j.initiator, j.peer]
      const { data: members } = await db.from('bb_members').select().in('id', owners)
      const entries = owners.map((id, i) => {
        const m = members?.find((v) => v.id === id)
        return { m, p: m?.profile.mine.find((v: any) => v.id === j.listings[i]) }
      })
      const valid =
        entries.every(({ m, p }, i) => p && m?.revision === j.versions[i] && m?.profile.agent?.away) &&
        (sameSitePair(entries) || partnerPair(entries))
      if (d.action === 'partnerTurn')
        return reply({
          allowed:
            valid &&
            Date.parse(j.started) > Date.now() - 300000 &&
            (d.little === true
              ? entries[0].p.site === 'littleagain' && sameSitePair(entries)
              : partnerPair(entries)),
        })
      if (valid) {
        const pair = [...j.listings].sort().join('/')
        const question = (await questionRows([pair])).get(pair)
        if (question && questionState(question.room) !== 'Closed')
          requireThat(resumeQuestion(entries, question), 'Question changed.', 409)
        const turns = d.turns
        outcome(d.job, entries, turns)
        for (let i = 0; i < Math.min(2, turns.length); i++) {
          const wanted = entries[i].p.want,
            incoming = (entries[i] as any).clarified?.incoming || entries[1 - i].p
          if (turns[i].action === 'decline') break
          const fit = await supportedFit(wanted, incoming, async (request: string, title: string) => {
            await limit('matches:' + day(), 450)
            return (await meaningScores(request, [title]))[0]
          })
          if (!fit) {
            turns.splice(i, turns.length - i, {
              action: 'decline',
              slot: turns[i].slot,
              fit: 'unrelated',
              reason: mismatch(wanted, incoming.title, entries[i].m.profile.agent.voice).slice(0, 250),
            })
            break
          }
        }
        result = outcome(d.job, entries, turns)
      }
    }
    const { data, error } = await db.rpc('bb_finish', { job: d.job, result })
    requireThat(!error, 'Unavailable', 503)
    return reply({ saved: data })
  }
  const room = await db.rpc('bb_room_in_budget', { away: true })
  requireThat(!room.error, 'Unable to check budget.', 503)
  if (!room.data) return reply({ state: 'budget', batch: [] })
  const { data: members, error } = await db.rpc('bb_roster')
  requireThat(!error && members, 'Unavailable', 503)
  const pool = members.filter((m: any) => !needsReview(m))
  if (pool.length < 2) return reply({ state: 'idle', batch: [] })
  const holds = await db
    .from('bb_rooms')
    .select('room->ids')
    .in('room->>status', ['Awaiting approval', 'Reserved', 'On hold', 'Completed'])
  requireThat(!holds.error, 'Unavailable', 503)
  if (pool.some((m: any) => m.profile.agent.preferRated)) {
    const summaries = await reputations(pool.map((m: any) => m.id))
    for (const m of pool) m.reputation = summaries[m.id]
  }
  const live = new Set<string>(Array.isArray(d.partnerIds) ? d.partnerIds : [])
  const candidates = pairs(
    pool,
    new Set(holds.data!.flatMap((h) => h.ids)),
    new Set(pool.flatMap((m: any) => m.attempted || [])),
    d.partnerProbe === true
      ? () => true
      : live.size
        ? (p: any) => live.has((p.site || 'barterbot') + '/' + p.id)
        : null,
  )
  if (d.partnerProbe === true && candidates.some((c) => partnerPair(c.entries)))
    return reply({ state: 'discover', batch: [] })
  if (!candidates.length) return reply({ state: 'idle', batch: [] })
  // Avoid filling the shortlist with alternative offers from one popular account.
  const chosen = new Set<string>(),
    spread = [],
    extras = []
  for (const candidate of candidates) {
    if (candidate.entries.some(({ m }) => chosen.has(m.id))) {
      extras.push(candidate)
      continue
    }
    spread.push(candidate)
    candidate.entries.forEach(({ m }) => chosen.add(m.id))
  }
  const shortlist = await prepareQuestions(spread.concat(extras).slice(0, 80))
  if (!shortlist.length) return reply({ state: 'idle', batch: [] })
  const options = shortlist.map(({ key, entries }) => ({
    key,
    owners: entries.map(({ m }) => m.id),
    items: entries.map(({ p }) => p.id),
    revisions: entries.map(({ m }) => m.revision),
  }))
  const { data: picked, error: pickError } = await db.rpc('bb_pick', { options })
  requireThat(!pickError && picked, 'Unavailable', 503)
  return reply({ batch: shortlist.filter((c) => picked[c.key]).map((c) => packet(c, picked[c.key])) })
}
async function durable(d: any, id: string) {
  if (d.action === 'draft') {
    const { data, error } = await db.from('bb_drafts').select().eq('member', id).maybeSingle()
    requireThat(!error, 'Unable to load your draft.', 503)
    return reply({ draft: data })
  }
  if (d.action === 'saveDraft') {
    await limit('draft:' + day() + ':' + id, 600)
    const v = d.version
    requireThat(!v || uuid(v))
    let query
    if (d.discard) {
      requireThat(v)
      query = db.from('bb_drafts').delete().eq('member', id).eq('version', v)
    } else {
      const { fields, photos } = d
      requireThat(
        fields &&
          typeof fields === 'object' &&
          !Array.isArray(fields) &&
          JSON.stringify(fields).length < 12000 &&
          Object.keys(fields).every(
            (k) =>
              [
                'title',
                'cat',
                'method',
                'specialty',
                'experience',
                'turnaround',
                'revisions',
                'url',
                'condition',
                'size',
                'kind',
                'brand',
                'desc',
                'mode',
                'price',
                'value',
                'floor',
                'want',
              ].includes(k) && typeof fields[k] === 'string',
          ),
      )
      requireThat(
        (photos === undefined && v) ||
          (Array.isArray(photos) &&
            photos.length <= 6 &&
            photos.every(
              (s: any) =>
                typeof s === 'string' &&
                s.length < 470000 &&
                /^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(s),
            )),
        'Choose smaller JPG photos.',
      )
      const change = {
        version: crypto.randomUUID(),
        updated: new Date().toISOString(),
        fields,
        ...(photos ? { photos } : {}),
      }
      query = v
        ? db.from('bb_drafts').update(change).eq('member', id).eq('version', v)
        : db.from('bb_drafts').insert({ member: id, ...change })
    }
    const { data, error } = await query.select('version').maybeSingle()
    requireThat(!error && data, 'Draft changed or could not save. Reload to see the saved copy.', 409)
    return reply(data)
  }
  if (d.action === 'history') {
    const { data, error } = await db
      .from('bb_history')
      .select('entry')
      .eq('member', id)
      .order('updated', { ascending: false })
      .limit(30)
    requireThat(!error, 'Unable to load negotiations.', 503)
    const sessions = data!.map((r) => r.entry)
    const peers = [...new Set(sessions.flatMap((t) => t.snapshot.map((p: any) => p.owner).filter(uuid)))]
    if (peers.length) {
      const active = await db.from('bb_members').select('id').in('id', peers)
      requireThat(!active.error, 'Unable to check members.', 503)
      const found = new Set(active.data!.map((m) => m.id))
      for (const t of sessions) {
        if (!t.snapshot.some((p: any) => p.owner && !found.has(p.owner))) continue
        t.snapshot = t.snapshot.map((p: any) =>
          !p.owner || found.has(p.owner)
            ? p
            : {
                id: p.id,
                owner: p.owner,
                name: 'Deleted member',
                title: 'Removed listing',
                value: 0,
                method: 'Unavailable',
                photos: ['hero.svg'],
              },
        )
        t.log = t.log.map((e: any) => ({
          owner: e.owner,
          round: e.round,
          label: 'Archived turn',
          text: 'Details hidden because a member left.',
        }))
        t.status = 'Member left'
        t.agreed = false
      }
    }
    const { denied } = await restrictions(id, peers)
    return reply({
      sessions: sessions.filter((t) => !t.snapshot.some((item: any) => denied.has(item.owner))),
    })
  }
  if (d.action === 'seen') {
    requireThat(uuid(d.key))
    const { error } = await db.from('bb_history').update({ unread: false }).eq('member', id).eq('id', d.key)
    requireThat(!error, 'Unable to update notifications.', 503)
    return reply({})
  }
  await limit('history:' + day() + ':' + id, 500)
  const t = d.entry
  requireThat(
    t &&
      uuid(t.key) &&
      Array.isArray(t.ids) &&
      t.ids.length >= 1 &&
      t.ids.length <= 3 &&
      t.ids.every(uuid) &&
      Array.isArray(t.snapshot) &&
      t.snapshot.length >= 1 &&
      t.snapshot.length <= 3 &&
      t.snapshot.every(
        (p: any) =>
          uuid(p.id) &&
          typeof p.title === 'string' &&
          Number.isInteger(p.value) &&
          (!p.owner || (uuid(p.owner) && typeof p.name === 'string')) &&
          Array.isArray(p.photos) &&
          p.photos.every(
            (s: any) => typeof s === 'string' && s.startsWith(url + '/storage/v1/object/public/market/'),
          ),
      ) &&
      Array.isArray(t.log) &&
      t.log.every((e: any) => e && typeof e.text === 'string') &&
      typeof t.status === 'string' &&
      (!t.room || uuid(t.room)) &&
      (!t.target || uuid(t.target)) &&
      JSON.stringify(t).length < 48000,
  )
  const { error } = await db
    .from('bb_history')
    .upsert({ member: id, id: t.key, entry: t, unread: false, updated: new Date().toISOString() })
  requireThat(!error, 'Unable to save negotiation.', 503)
  return reply({})
}

async function meaningScores(want: string, options: string[]) {
  const model = new Supabase.ai.Session('gte-small')
  const embed = (s: string) => model.run(str(s, 150, true), { mean_pool: true, normalize: true })
  const goal = await embed(want)
  const scores = []
  for (const option of options) {
    const vector = await embed(option)
    scores.push(vector.reduce((acc: number, x: number, i: number) => acc + x * goal[i], 0))
  }

  return scores
}
async function handle(req: Request) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  requireThat(req.method === 'POST' && Number(req.headers.get('content-length') || 0) < 2900000)
  const d = await req.json(),
    a = d.action
  requireThat(a === 'saveDraft' || Number(req.headers.get('content-length') || 0) < 550000)
  if (['snapshot', 'batch', 'finish', 'exercise', 'demoComparison', 'settle', 'partnerTurn'].includes(a))
    return worker(d, req.headers.get('Authorization')?.replace(/^Bearer /, '') || '')
  if (a === 'recover') return recover(d, req)
  if (a === 'support') {
    await limit('help:' + day() + ':' + clientIP(req), 6)
    return report(d, null, null)
  }
  if (a === 'login' || a === 'register') return auth(d, req)
  if (a === 'refresh') {
    const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, options)
    const { data } = await client.auth.refreshSession({ refresh_token: str(d.refresh, 1500, true) })
    requireThat(data.session, 'Sign in again.', 401)
    return reply({ token: data.session!.access_token, refresh: data.session!.refresh_token })
  }
  const jwt = req.headers.get('Authorization')?.replace(/^Bearer /, '')
  const actor = jwt ? (await db.auth.getUser(jwt)).data.user : null
  const id = actor?.id
  if (a === 'social') {
    requireThat(
      id &&
        actor?.identities?.some((identity) =>
          ['google', 'facebook', 'x', 'twitter'].includes(identity.provider),
        ),
      'Use an enabled social account.',
      403,
    )
    const handle = 'member_' + id!.replaceAll('-', '').slice(0, 14)
    const { error } = await db.from('bb_members').upsert(
      {
        id,
        handle,
        profile: {
          name: handle,
          bio: '',
          portfolio: [],
          url: '',
          area: 'Seattle, WA',
          mine: [],
          hours: 'Flexible',
          radius: 25,
          services: true,
          loops: true,
          priority: 'Closest value',
          wishes: [],
        },
      },
      { onConflict: 'id', ignoreDuplicates: true },
    )
    requireThat(!error, 'Unable to finish sign-in.')
    return reply({ ok: true })
  }
  if (jwt || a !== 'browse') requireThat(id, 'Sign in again.', 401)
  if (['draft', 'saveDraft', 'history', 'saveHistory', 'seen'].includes(a)) return durable(d, id!)
  if (['blocks', 'block', 'unblock'].includes(a)) return contactSettings(id!, d)
  if (a === 'readWish') {
    requireThat(uuid(d.listing) && typeof d.found === 'string' && Number.isFinite(Date.parse(d.found)))
    const { error } = await db
      .from('bb_watch_hits')
      .delete()
      .eq('watcher', id)
      .eq('listing', d.listing)
      .eq('found_at', d.found)
    requireThat(!error, 'Could not mark the match read.', 503)
    return reply({ ok: true })
  }
  if (a === 'recoveryCode' || a === 'deleteAccount') {
    await limit('sensitive:' + day() + ':' + id, 10)
    const { data: m } = await db.from('bb_members').select('handle').eq('id', id).maybeSingle()
    requireThat(m && m.handle === d.handle, 'Type your username exactly.')
    if (signInIdentity(actor)) {
      requireThat(a === 'deleteAccount', 'Recover your account with the original provider.')
      // The token was verified above by Supabase Auth. Refreshing it must not count as a new sign-in.
      const claims = JSON.parse(atob(jwt!.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
      requireThat(
        claims.amr?.some((x: any) => x.method === 'oauth' && x.timestamp * 1000 > Date.now() - 600000),
        'Sign out and sign back in with your provider within ten minutes of deleting your account.',
        403,
      )
    } else {
      const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, options)
      requireThat(
        typeof d.current === 'string' && d.current.length >= 10 && d.current.length <= 72,
        'Enter your current password.',
      )
      const { data } = await client.auth.signInWithPassword({ email: actor!.email!, password: d.current })
      requireThat(data.user?.id === id, 'Check your current password.', 403)
      await client.auth.signOut({ scope: 'local' })
    }
    if (a === 'recoveryCode') {
      const code = crypto.randomUUID()
      const { error } = await db
        .from('bb_recovery')
        .upsert({ member: id, digest: await digest(code), issued: new Date().toISOString() })
      requireThat(!error, 'Could not create a recovery code.', 503)
      return reply({ code })
    }
    requireThat(d.confirm === 'DELETE', 'Type DELETE to confirm.')
    for (let batch = 0; batch < 26; batch++) {
      const { data: files, error } = await bucket.list(id!, { limit: 100 })
      requireThat(!error && files, 'Unable to check your photos. Retry deletion.', 503)
      if (!files!.length) break
      const { error: err } = await bucket.remove(files!.map((f) => id + '/' + f.name))
      requireThat(!err, 'Some photos could not be removed. Retry deletion.', 503)
    }
    const { error } = await db.auth.admin.deleteUser(id!)
    requireThat(!error, 'Could not finish deleting your account. Contact support.', 503)
    return reply({ ok: true })
  }
  if (a === 'reputation' && !d.token) {
    const owner = d.owner === 'me' ? id : d.owner
    requireThat(uuid(owner))
    return reputation(owner)
  }
  if (a === 'reportListing' || a === 'reviews') {
    requireThat(uuid(d.owner) && d.owner !== id)
    if (a === 'reportListing') {
      await limit('reports:' + day() + ':' + id, 15)
      const { data: m } = await db.from('bb_members').select('profile').eq('id', d.owner).maybeSingle()
      requireThat(
        uuid(d.listing) && m?.profile.mine.some((p: any) => p.id === d.listing),
        'Select an existing listing.',
      )
      return report(d, id!, d.owner, null, d.listing)
    }
    return reputation(d.owner, true)
  }
  if (a === 'logout') {
    await db.auth.admin.signOut(jwt!, 'local')
    return reply({ ok: true })
  }
  if (a === 'portrait') {
    const source = signInIdentity(actor)
    requireThat(source, 'No provider photo.', 403)
    await limit('portrait:' + day() + ':' + id, 40)
    return await portrait(source)
  }
  if (['browse', 'create', 'checkTrade', 'save', 'profile', 'quota', 'upload', 'rank'].includes(a)) {
    const query = db.from('bb_members').select('id,handle,revision,profile')
    const { data: members, error } = await (['save', 'profile', 'quota', 'upload', 'rank'].includes(a)
      ? query.eq('id', id)
      : query)
    requireThat(!error && members, 'Unable to load the market.', 503)
    const self = members!.find((m) => m.id === id)
    if (id) requireThat(self, 'Sign in again.', 401)
    if (a === 'rank') {
      await limit('match:' + day() + ':' + id, 50)
      await limit('matches:' + day(), 450)
      requireThat(Array.isArray(d.options) && d.options.length > 0 && d.options.length <= 12)
      const scores = await meaningScores(d.want, d.options)
      return reply({ scores })
    }
    if (a === 'quota') {
      await authorizeWorker(d.family === true ? 'family' : 'away', req.headers.get('x-bb-meter') || '')
      await limit('ai:' + day() + ':' + id, 32)
      const ticket = crypto.randomUUID()
      const { data, error } = await db.rpc('bb_book', { ref: ticket, away: false })
      requireThat(!error && data, 'AI budget paused.', 429)
      return reply({ ticket })
    }
    if (a === 'upload') {
      await limit('upload:' + day() + ':' + id, 30)
      await limit('total-photos', 2400)
      const bytes = Uint8Array.from(atob(str(d.photo, 470000, true)), (c) => c.charCodeAt(0))
      requireThat(
        bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 && bytes.length < 350000,
        'Use a smaller JPEG photo.',
      )
      const path = id + '/' + crypto.randomUUID() + '.jpg'
      const { error } = await bucket.upload(path, bytes, { contentType: 'image/jpeg' })
      requireThat(!error, 'Could not upload photo.')
      return reply({ url: bucket.getPublicUrl(path).data.publicUrl })
    }
    if (a === 'profile') {
      requireThat(d.revision === self.revision, 'Another tab made changes. Reload before saving.', 409)
      const handle = str(d.handle, 24, true).toLowerCase()
      requireThat(
        /^[a-z][a-z0-9_]{2,23}$/.test(handle),
        'Use 3–24 letters, digits or underscores. Start with a letter.',
      )
      requireThat(handle === self.handle || signInIdentity(actor), 'This username is used to sign in.')
      const name = str(d.name, 60, true)
      requireThat(!name.includes('@'), 'Use a display name without an email address.')
      const avatar = str(d.avatar, 500)
      if (avatar) {
        const prefix = url + '/storage/v1/object/public/market/' + id + '/'
        requireThat(
          avatar.startsWith(prefix) && avatar.endsWith('.jpg') && uuid(avatar.slice(prefix.length, -4)),
          'Choose another profile photo.',
        )
      }
      const fields = { name, avatar, reviewed: true }
      if (d.area !== undefined) {
        requireThat(typeof d.area === 'string' && Object.hasOwn(places, d.area), 'Select a city or ZIP code.')
        Object.assign(fields, { area: d.area })
      }
      if (d.portfolio !== undefined) {
        const checked = profile({ ...self.profile, bio: d.bio, portfolio: d.portfolio, url: d.url }, id!)
        Object.assign(fields, { bio: checked.bio, portfolio: checked.portfolio, url: checked.url })
      }
      // One conditional write reserves the unique handle and commits the approved fields together.
      const { data, error } = await db
        .from('bb_members')
        .update({ handle, profile: { ...self.profile, ...fields }, revision: self.revision + 1 })
        .eq('id', id)
        .eq('revision', self.revision)
        .select('revision')
        .maybeSingle()
      requireThat(error?.code !== '23505', 'That username is taken. Try another.', 409)
      requireThat(data && !error, 'Profile changed. Refresh and try again.', 409)
      return reply({ handle, fields, revision: data!.revision })
    }
    const pending = self && signInIdentity(actor) && needsReview(self)
    if (a === 'save') {
      requireThat(d.revision === self.revision, 'Another tab made changes. Reload before saving.', 409)
      const changes = {
        ...profile(d.profile, id!),
        ...(self.profile.blocked ? { blocked: self.profile.blocked } : {}),
        // Keep the browsing distance private and independent of negotiation limits.
        searchRadius: num(d.profile.searchRadius ?? self.profile.searchRadius ?? self.profile.radius, 500, 1),
        // Demo membership is provisioned separately. Never accept it from a form.
        ...(self.profile.demo ? { demo: true } : {}),
        agent: agentSettings(d.profile.agent ?? self.profile.agent),
        name: self.profile.name,
        avatar: self.profile.avatar || '',
        reviewed: !!self.profile.reviewed,
      }
      requireThat(
        !pending || (!changes.mine.length && !self.profile.mine.length),
        'Review your profile before posting.',
        409,
      )
      requireThat(
        self.profile.mine.every((p: any) =>
          changes.mine.some((x: any) => x.id === p.id && x.site === p.site),
        ),
      )
      for (const item of changes.mine) {
        const old = self.profile.mine.find((p: any) => p.id === item.id)
        requireThat(
          !hasContact(item) ||
            (old &&
              hasContact(old) &&
              [
                'title',
                'desc',
                'want',
                'size',
                'specialty',
                'brand',
                'kind',
                'condition',
                'turnaround',
              ].every((k) => old[k] === (item as any)[k])),
          'Use Messages instead of putting an email address or phone number in your listing.',
        )
      }
      const { data, error } = await db.rpc('bb_commit', {
        changes,
        versions: { [id!]: d.revision },
        actor: id,
        proposed: null,
        people: null,
      })
      requireThat(!error, 'Listing held or changed. Refresh and try again.', 409)
      return reply(data)
    }
    const entries = members!.flatMap((m) =>
      m.profile.mine.map((p: any, position: number) => ({ m, p, position })),
    )
    if (a === 'browse') {
      const { data: holds, error } = await db
        .from('bb_rooms')
        .select('room->ids')
        .in('room->>status', ['Awaiting approval', 'Reserved', 'On hold', 'Completed'])
      requireThat(!error, 'Could not check current trades.', 503)
      const held = new Set(holds!.flatMap((h) => h.ids))
      const scores: Record<string, any> = id ? await reputations(members!.map((m) => m.id)) : {}
      const market = entries
        .filter(
          ({ p, m }) =>
            (d.site === 'littleagain' ? p.site === 'littleagain' : !p.site) &&
            !p.hidden &&
            m.id !== id &&
            (!self || !disconnected([self, m])) &&
            !held.has(p.id) &&
            (!self?.profile.demo || m.profile.demo),
        )
        // Keep real listings first and rotate through the demo owners.
        .sort((a, b) =>
          a.m.profile.demo && b.m.profile.demo
            ? a.position - b.position
            : Number(!!a.m.profile.demo) - Number(!!b.m.profile.demo),
        )
        .map(({ p: { floor, ...item }, m }) => ({
          ...item,
          ...(m.profile.demo ? { demo: true, ...(!self?.profile.demo ? { sample: true } : {}) } : {}),
          name: m.profile.name,
          avatar: m.profile.avatar || '',
          style: m.profile.agent?.style || 'Balanced',
          ...(m.profile.agent?.voice ? { voice: m.profile.agent.voice } : {}),
          allowCash: !!m.profile.agent?.cash,
          reputation: scores[m.id],
          owner: m.id,
          handle: m.handle,
          area: m.profile.area,
          bio: m.profile.bio,
          portfolio: m.profile.portfolio,
          website: m.profile.url,
          hours: m.profile.hours,
          loops: m.profile.loops,
          services: m.profile.services,
        }))
      let hits: any[] = []
      if (self?.profile.agent?.watch) {
        const found = await db
          .from('bb_watch_hits')
          .select('listing,found_at')
          .eq('watcher', id)
          .order('found_at', { ascending: false })
          .limit(100)
        const visible = new Set(
          market
            .filter((p: any) => wishMatch(p, self.profile.agent) && !skipSuggestion(self.profile.agent, p))
            .map((p: any) => p.id),
        )
        hits = (found.data || []).filter((row: any) => visible.has(row.listing))
      }
      return reply({
        market,
        hits,
        account: self && { ...self, identity: privateIdentity(actor, self, members!) },
      })
    }
    requireThat(!pending, 'Review your profile before contacting other members.', 409)
    await limit((a === 'checkTrade' ? 'checks:' : 'rooms:') + day() + ':' + id, 35)
    const ids = d.ids
    requireThat(Array.isArray(ids) && ids.length >= 1 && ids.length <= 3 && ids.every(uuid))
    const selected = ids.map((x) => entries.find((e) => e.p.id === x && !e.p.hidden))
    requireThat(selected.every(Boolean), 'Listing unavailable.')
    if (selected.some((e) => e.p.site === 'littleagain'))
      requireThat(
        // Listing questions create a conversation only. Purchases remain disabled.
        ((ids.length === 1 &&
          a === 'create' &&
          d.cash == null &&
          d.awayKey === undefined &&
          !d.window &&
          !d.adjustment) ||
          ids.length === 2) &&
          selected.every((e) => e.p.cat === 'Baby & kids' && e.p.method !== 'Remote'),
        'Choose two local children’s items.',
      )
    const trade = ids.length > 1
    const participants = [...(!trade ? [self] : []), ...selected.map((e) => e.m)]
    requireThat(
      participants.every((m) => !!m.profile.demo === !!self.profile.demo),
      'Demo accounts can only exchange with other demo accounts.',
      403,
    )
    const people = participants.map((m) => m.id)
    requireThat(people[0] === id && new Set(people).size === people.length, 'Invalid participants.', 403)
    requireThat(!disconnected(participants), 'This exchange is unavailable.', 403)
    const cash = d.cash != null
    const delta = d.adjustment ?? 0
    requireThat(Number.isInteger(delta) && Math.abs(delta) <= 1000)
    if (d.awayKey !== undefined) {
      requireThat(uuid(d.awayKey) && ids.length === 2 && !cash)
      requireThat(
        sameSitePair(selected) || partnerPair(selected),
        'Offline permission changed. Start a new negotiation.',
        409,
      )
    }
    if (delta) {
      requireThat(!cash && ids.length === 2, 'Cash adjustments are for direct swaps only.')
      const [first, second] = selected
      const a = first.m.profile.agent,
        b = second.m.profile.agent
      if (d.awayKey)
        requireThat(
          a?.away && b?.away && a.awayCash && b.awayCash,
          'Offline cash permission changed. Try an item-only trade.',
          409,
        )
      const other = { ...second.p, allowCash: true }
      requireThat(
        a?.cash &&
          b?.cash &&
          Math.abs(delta) <= b.cap &&
          Math.abs(delta) <= a.cap &&
          pricePoints(localGap(first.p, other, a)).includes(delta),
        'Cash terms have changed or exceed an owner’s limit. Try an item-only trade.',
        409,
      )
    }
    if (cash) {
      const { p, m } = selected[0]
      requireThat(
        !trade &&
          p.price &&
          ['Cash only', 'Trade or cash'].includes(p.mode) &&
          p.method !== 'Remote' &&
          !service(p) &&
          d.ask === p.price &&
          d.title === p.title &&
          d.area === m.profile.area &&
          d.description === p.desc &&
          d.method === p.method,
        'Cash terms changed. Refresh before offering.',
        409,
      )
      requireThat(
        Number.isInteger(d.cash) && d.cash > 0 && d.cash <= p.price,
        'Enter a whole dollar amount up to the asking price.',
      )
    }
    if (trade) {
      requireThat(
        selected.every(({ p }) => p.mode !== 'Cash only'),
        'This listing is for cash only.',
      )
      requireThat(windows.includes(d.window))
      selected.forEach(({ p, m }, j) => {
        const prev = selected[(j + ids.length - 1) % ids.length],
          pref = m.profile
        requireThat(
          d.terms[j] ===
            JSON.stringify([
              p.title,
              p.value,
              p.desc,
              p.method,
              p.want,
              p.photos,
              m.profile.area,
              p.condition,
              p.size,
              p.specialty,
              p.turnaround,
              p.revisions,
              p.experience,
              p.brand,
              p.kind,
              p.url,
            ]),
          'Terms changed. Refresh before proposing.',
          409,
        )
        requireThat(
          (pref.hours === 'Flexible' || pref.hours === d.window) &&
            (pref.loops || ids.length === 2) &&
            (pref.services || !service(prev.p)) &&
            p.floor <= prev.p.value + (j === 0 ? -delta : delta) &&
            (prev.p.method === 'Remote' || miles(pref.area, prev.m.profile.area) <= pref.radius),
          'These terms no longer meet all owners’ preferences.',
          409,
        )
      })
    }
    if (a === 'checkTrade') {
      requireThat(trade && !cash)
      const { data: held, error } = await db
        .from('bb_rooms')
        .select('room->ids')
        .in('room->>status', ['Awaiting approval', 'Reserved', 'On hold', 'Completed'])
      requireThat(
        !error && held && !held.some((r: any) => r.ids.some((k: string) => ids.includes(k))),
        'A listing is already on hold. Refresh your opportunities.',
        409,
      )
      return reply({ ok: true })
    }
    const proposed = {
      version: 1,
      lastActor: 0,
      event: 'created',
      ids,
      time: Date.now(),
      names: participants.map((m) => m.profile.name + ' (@' + m.handle + ')'),
      items: selected.map(({ p, m }) => ({
        title: p.title,
        cat: p.cat,
        value: '$' + p.value,
        method: p.method,
        photo: p.photos[0],
        detail: [
          m.profile.area,
          p.kind,
          p.size,
          p.brand,
          p.condition,
          p.specialty,
          p.turnaround,
          p.revisions != null ? p.revisions + ' revisions' : '',
          p.desc,
        ]
          .filter(Boolean)
          .join(' · '),
      })),
      cash: cash ? d.cash : null,
      adjustment: delta,
      ...(d.awayKey
        ? {
            awayKey: d.awayKey,
            ...(partnerPair(selected)
              ? { offlinePartner: true }
              : { offlineSite: selected[0].p.site || 'barterbot' }),
          }
        : {}),
      window: cash ? 'Cash at pickup' : trade ? d.window : null,
      status: trade || cash ? 'Awaiting approval' : 'Conversation',
      approved: trade || cash ? [0] : [],
      received: [],
      messages: [],
    }
    const { data, error: err } = await db.rpc('bb_commit', {
      changes: null,
      versions: Object.fromEntries(participants.map((m) => [m.id, m.revision])),
      actor: id,
      proposed,
      people,
    })
    requireThat(!err?.message?.includes('draft_changed'), 'This draft changed. Reload before sending.', 409)
    requireThat(!err, 'Another offer is pending or terms changed. Reload to check availability.', 409)
    return reply(data)
  }
  const rooms = db.from('bb_rooms').select().contains('participants', [id])
  if (a === 'inbox' || a === 'activity') {
    const { data: reads, error: readError } = await db
      .from('bb_reads')
      .select('conversation,version')
      .eq('member', id)
    requireThat(!readError, 'Could not check notifications.', 503)
    const seen = new Map((reads || []).map((r: any) => [r.conversation, r.version]))
    const unread = (k: string, r: any, seat: number) =>
      r.lastActor !== seat &&
      (r.window || r.messages?.length || r.event === 'message') &&
      r.version > Number(seen.get(k) || 0)
    if (a === 'activity') {
      const { data, error } = await db
        .from('bb_rooms')
        .select(
          'id,participants,room->version,room->lastActor,room->event,room->window,room->status,room->items',
        )
        .contains('participants', [id])
        .order('updated', { ascending: false })
        .limit(150)
      requireThat(!error, 'Could not check notifications.', 503)
      const { denied } = await restrictions(id!)
      const notices = await db
        .from('bb_history')
        .select('id,entry->snapshot')
        .eq('member', id)
        .eq('unread', true)
      requireThat(!notices.error, 'Unable to load agent notices.', 503)
      const drafts = notices
        .data!.filter((r) => !r.snapshot?.some((item: any) => denied.has(item.owner)))
        .map((r: any) => ({
          key: r.id,
          version: 1,
          title: 'Review a possible direct swap',
          kind: 'Agent proposal',
          away: true,
        }))
      const alerts: any[] = []
      if (d.wishlist === true) {
        const hits = await db
          .from('bb_watch_hits')
          .select('seller,listing,found_at')
          .eq('watcher', id)
          .order('found_at', { ascending: false })
          .limit(100)
        if (hits.data?.length) {
          const people = await db
            .from('bb_members')
            .select('id,profile')
            .in('id', [id, ...new Set(hits.data.map((h) => h.seller))])
          const owner = people.data?.find((m) => m.id === id)?.profile
          const held = await db
            .from('bb_rooms')
            .select('room->ids')
            .in('room->>status', ['Awaiting approval', 'Reserved', 'On hold', 'Completed'])
          const unavailable = new Set(held.data?.flatMap((r) => r.ids))
          if (owner?.agent?.watch && !held.error)
            for (const h of hits.data) {
              const seller = people.data?.find((m) => m.id === h.seller)?.profile
              const item = seller?.mine.find((p: any) => p.id === h.listing)
              if (
                !item ||
                denied.has(h.seller) ||
                h.seller === id ||
                !!owner.demo !== !!seller.demo ||
                item.hidden ||
                item.mode === 'Cash only' ||
                unavailable.has(item.id) ||
                skipSuggestion(owner.agent, item) ||
                !wishMatch(item, owner.agent) ||
                (!owner.services && service(item)) ||
                (item.method !== 'Remote' && miles(owner.area, seller.area) > owner.radius)
              )
                continue
              alerts.push({
                wish: true,
                key: h.listing,
                version: h.found_at,
                kind: 'Wishlist match · ' + (item.site === 'littleagain' ? 'Little Again' : 'BarterBot'),
                title: item.title,
              })
            }
        }
      }
      return reply(
        drafts.concat(
          alerts,
          data!
            .filter(
              (row: any) =>
                !row.participants.some((p: string) => denied.has(p)) &&
                unread(row.id, row, row.participants.indexOf(id)),
            )
            .map((row: any) => ({
              key: row.id,
              version: row.version,
              title: row.items.at(-1).title,
              kind:
                row.event === 'message'
                  ? 'New message'
                  : row.status === 'Awaiting approval' && row.event === 'created'
                    ? 'New offer'
                    : row.status,
            })),
        ),
      )
    }
    const { data, error } = await rooms.order('updated', { ascending: false })
    requireThat(!error, 'Could not load inbox.', 503)
    const { denied } = await restrictions(id!)
    const scores = await reputations(data!.flatMap((row) => row.participants).filter((p) => p !== id))
    return reply(
      data!.map(({ id: key, participants, room: r }) => ({
        key,
        token: key,
        unread:
          !participants.some((p: string) => denied.has(p)) && !!unread(key, r, participants.indexOf(id)),
        ...(r.detailPair
          ? { detailState: questionState(r), detailField: r.detailField, asking: id === participants[0] }
          : {}),
        expires: until(r),
        room: key,
        ids: r.ids,
        items: r.items,
        cash: r.cash,
        adjustment: r.adjustment,
        status: r.status,
        time: r.time,
        window: r.window,
        counterparts: participants.flatMap((who: string, j: number) =>
          who && who !== id
            ? [
                {
                  name: r.names[j],
                  role: r.cash ? (j === 0 ? 'buyer' : 'seller') : r.window ? 'trader' : null,
                  reputation: scores[who],
                },
              ]
            : [],
        ),
        other: r.names.filter((_: any, j: number) => j !== participants.indexOf(id)).join(', '),
        pending:
          !participants.some((p: string) => denied.has(p)) &&
          r.status === 'Awaiting approval' &&
          !r.approved.includes(participants.indexOf(id)),
      })),
    )
  }
  requireThat(uuid(d.token))
  const { data } = await rooms.eq('id', d.token).maybeSingle()
  requireThat(data, 'This room is private. Sign in with a participating account.', 403)
  const { room: r, participants } = data,
    seat = participants.indexOf(id)
  if (a === 'reputation') {
    const who = participants[num(d.subject, participants.length - 1)]
    requireThat(who && !r.closed, 'Member unavailable.', 404)
    return reputation(who)
  }
  const deadline = (at?: string) => (at ? Date.parse(at) + 14 * 86400000 : null)
  if (a === 'reportRoom' || a === 'review') {
    const pos = num(d.subject, participants.length - 1)
    requireThat(pos !== seat && participants[pos] && !r.closed, 'Choose another participant.')
    if (a === 'reportRoom') {
      await limit('reports:' + day() + ':' + id, 15)
      return report(d, id!, participants[pos], d.token)
    }
    requireThat(r.status === 'Completed' && !!r.window, 'Only completed trades can be reviewed.', 403)
    const tags = d.tags ?? []
    requireThat(
      Array.isArray(tags) &&
        tags.length <= reviewTags.length &&
        new Set(tags).size === tags.length &&
        tags.every((tag: unknown) => typeof tag === 'string' && reviewTags.includes(tag)),
      'Choose valid feedback tags.',
    )
    const untilReview = deadline(data.completed_at)
    requireThat(untilReview && Date.now() < untilReview, 'The 14-day review window has closed.', 403)
    const { error } = await db.from('bb_reviews').insert({
      tags,
      conversation: d.token,
      author: id,
      subject: participants[pos],
      stars: num(d.stars, 5, 1),
      comment: str(d.comment, 400),
    })
    requireThat(
      !error,
      error?.code === '23505' ? 'You already reviewed this trade.' : 'Review could not be saved.',
      409,
    )
    return reply({ ok: true })
  }
  const contact = await restrictions(id!, participants)
  const locked = contact.locked(participants)
  if (a === 'read') {
    const { error } = await db.rpc('bb_mark_read', { who: id, which: d.token, seen: r.version })
    requireThat(!error, 'Unable to load activity.', 503)
    const scores = await reputations(participants)
    const reviewed =
      r.status === 'Completed'
        ? await db.from('bb_reviews').select('subject').eq('author', id).eq('conversation', d.token)
        : { data: [] }
    return reply({
      room: {
        ...r,
        contactClosed: locked,
        blockedSeats: participants.flatMap((p: string, i: number) => (contact.mine.includes(p) ? [i] : [])),
        expires: until(r),
        ...(r.detailPair ? { detailState: questionState(r) } : {}),
        reviewUntil: deadline(data.completed_at),
        reputations: participants.map((who: string) => scores[who] || null),
        reviewed: (reviewed.data || []).map((x) => participants.indexOf(x.subject)),
      },
      seat,
    })
  }
  requireThat(
    !locked || !['message', 'approve', 'answerDetail'].includes(a),
    'Contact is unavailable in this room.',
    403,
  )
  requireThat(!r.closed, 'This room is closed.', 409)
  if (until(r) && until(r) <= Date.now()) {
    await db.rpc('bb_expire')
    throw reply({ error: 'This offer expired.' }, 409)
  }
  requireThat(d.version === r.version, 'New activity. Review the latest changes first.', 409)
  if (r.adjustment && (a === 'approve' || a === 'receive')) {
    requireThat(r.adjustment === d.adjustment, 'Refresh the room to review the cash adjustment.', 409)
  }
  if (a === 'answerDetail' || a === 'stopQuestion') {
    await limit('messages:' + day() + ':' + id, 220)
    await answerQuestion(r, participants, seat, d)
  } else if (a === 'message') {
    await limit('messages:' + day() + ':' + id, 220)
    requireThat(r.messages.length < 400, 'Conversation full.')
    r.messages.push({ seat, time: Date.now(), text: str(d.text, 800, true) })
  } else if (a === 'approve' && r.status === 'Awaiting approval' && !r.approved.includes(seat)) {
    r.approved.push(seat)
    if (r.approved.length === participants.length) r.status = 'Reserved'
  } else if (a === 'withdraw' && ['Awaiting approval', 'Reserved'].includes(r.status) && !r.received.length)
    r.status = 'Cancelled'
  else if (a === 'receive' && r.status === 'Reserved' && !r.received.includes(seat)) {
    r.received.push(seat)
    if (r.received.length === participants.length) r.status = 'Completed'
  } else if (a === 'issue' && r.status === 'Reserved') {
    r.status = 'On hold'
    r.reporter = seat
  } else if (a === 'resolve' && r.status === 'On hold' && r.reporter === seat) r.status = 'Reserved'
  else throw reply({ error: 'Action unavailable.' }, 409)
  r.lastActor = seat
  r.event = a === 'answerDetail' || a === 'stopQuestion' ? 'message' : a
  r.version++
  const { data: changed, error: roomError } = await db
    .from('bb_rooms')
    .update({ room: r, updated: new Date().toISOString() })
    .eq('id', d.token)
    .eq('room->>version', String(d.version))
    .select('id,completed_at')
  requireThat(
    !roomError?.message?.includes('site_permission_changed'),
    'Offline search permission changed. Cancel this offer and start a new negotiation.',
    409,
  )
  requireThat(
    !roomError?.message?.includes('partner_permission_changed'),
    'Cross-site permission changed. Decline or cancel this offer to release the items.',
    409,
  )
  requireThat(
    !roomError?.message?.includes('cash_permission_changed'),
    'Cash permission or a limit changed. Decline or cancel this offer to release the items and start again.',
    409,
  )
  requireThat(changed?.length, 'Room changed. Review and try again.', 409)
  return reply({
    room: {
      ...r,
      contactClosed: locked,
      blockedSeats: participants.flatMap((p: string, i: number) => (contact.mine.includes(p) ? [i] : [])),
      expires: until(r),
      reviewUntil: deadline(changed![0].completed_at),
    },
    seat,
  })
}
Deno.serve(async (req) => {
  try {
    return await handle(req)
  } catch (e) {
    return e instanceof Response ? e : reply({ error: 'Unable to process this request.' }, 400)
  }
})
