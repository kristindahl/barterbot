import { PGlite } from '@electric-sql/pglite'
import { stripTypeScriptTypes } from 'node:module'
import { readFileSync } from 'node:fs'
import * as matching from '../../public/matching.js'
import { sha } from '../../api/_lib/worker.mjs'
import { strict as assert } from 'node:assert'
export const root = '../../'
export const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8')
const file = (p) => read(root + p)
export const market = 'https://fixture.invalid/functions/v1/market'
const supa = new URL(file('public/exchange.js').match(/https:[^']+/)[0]).origin
export const SQL = new PGlite()
export const run = async (stmt, args = []) => (await SQL.query(stmt, args)).rows
await SQL.exec(
  'create schema auth;create schema storage;create table storage.objects(name text,metadata jsonb,bucket_id text);create table auth.identities(user_id uuid,provider text,provider_id text);create table auth.users(id uuid primary key, created_at timestamptz default now());create role anon;create role authenticated;create role service_role;',
)
for (const part of [
  'market',
  'watch',
  'beta',
  'durable',
  '20261230020908_meter_ai_and_share_background_capacity',
  '20261230023951_verified_reputation',
  '20261230030014_separate_demo_watches',
  '20261230154514_offline_cash_consent',
  '20261230211300_partner_consent',
  '20261231023700_site_consent',
  '20261231180000_clarification',
  '20270101220000_wishlist_alternatives',
]) {
  const sql = file('backend/' + part + '.sql')
    .split('insert into storage.buckets')[0]
    .split('-- Run once per minute')[0]
  await SQL.exec(sql)
}
process.env.CRON_SECRET = crypto.randomUUID() + crypto.randomUUID()
await run("insert into bb_workers values('away',$1)", [sha(sha('away:' + process.env.CRON_SECRET))])
const ident = (x) => {
  assert.match(x, /^[a-zA-Z_]+$/)
  return '"' + x + '"'
}
const field = (x) => {
  const [a, b] = x.split(/->>?/)
  return b ? ident(a) + (x.includes('->>') ? '->>' : '->') + "'" + ident(b).slice(1, -1) + "'" : ident(a)
}
function from(table) {
  let fields = '*',
    where = [],
    order = '',
    limit = '',
    mode = 'select',
    values,
    params = []
  const add = (x) => {
    params.push(x)
    return '$' + params.length
  }
  const result = async () => {
    try {
      const filters = where.length ? ' where ' + where.join(' and ') : ''
      let sql
      if (mode === 'select') sql = 'select ' + fields + ' from ' + ident(table) + filters + order + limit
      if (mode === 'delete') sql = 'delete from ' + ident(table) + filters + ' returning *'
      if (mode === 'insert')
        sql =
          'insert into ' +
          ident(table) +
          '(' +
          Object.keys(values).map(ident) +
          ') values(' +
          Object.values(values).map((v) =>
            add(['bb_members', 'bb_drafts'].includes(table) && typeof v === 'object' ? JSON.stringify(v) : v),
          ) +
          ') returning *'
      if (mode === 'upsert') {
        if (table === 'bb_members') {
          sql = 'insert into bb_members(id,handle,profile) values($1,$2,$3) on conflict(id) do nothing'
          params = [values.id, values.handle, JSON.stringify(values.profile)]
        } else if (table === 'bb_recovery') {
          sql =
            'insert into bb_recovery(member,digest,issued) values($1,$2,$3) on conflict(member) do update set digest=excluded.digest, issued=excluded.issued'
          params = [values.member, values.digest, values.issued]
        } else {
          assert.equal(table, 'bb_history')
          sql =
            'insert into bb_history(member,id,entry,unread,updated) values($1,$2,$3,$4,$5) on conflict(member,id) do update set entry=excluded.entry, unread=excluded.unread,updated=excluded.updated returning *'
          params = [values.member, values.id, JSON.stringify(values.entry), values.unread, values.updated]
        }
      }
      if (mode === 'update')
        sql =
          'update ' +
          ident(table) +
          ' set ' +
          Object.entries(values)
            .map(([k, v]) => ident(k) + '=' + add(typeof v === 'object' ? JSON.stringify(v) : v))
            .join(',') +
          filters +
          ' returning *'
      return { data: await run(sql, params) }
    } catch (error) {
      if (error.code !== '23505') console.log('query', table, error.code, error.message)
      return { error }
    }
  }
  return {
    select(cols = '*') {
      fields =
        cols === '*'
          ? '*'
          : cols
              .split(',')
              .map((c) => field(c) + (c.includes('->') ? ' as ' + ident(c.split(/->>?/)[1]) : ''))
              .join(',')
      return this
    },
    delete() {
      mode = 'delete'
      return this
    },
    upsert(o) {
      mode = 'upsert'
      values = o
      return this
    },
    insert(o) {
      mode = 'insert'
      values = o
      return this
    },
    update(o) {
      mode = 'update'
      values = o
      return this
    },
    eq(c, v) {
      where.push(field(c) + '=' + add(v))
      return this
    },
    in(c, v) {
      where.push(field(c) + ' in (' + v.map(add) + ')')
      return this
    },
    contains(c, v) {
      where.push(field(c) + ' @> ' + add(v) + '::uuid[]')
      return this
    },
    order(k, o) {
      order = ' order by ' + field(k) + (o.ascending ? ' asc' : ' desc')
      return this
    },
    limit(n) {
      limit = ' limit ' + Number(n)
      return this
    },
    then(resolve, reject) {
      return result().then(resolve, reject)
    },
    async maybeSingle() {
      const r = await result()
      return { ...r, data: r.data?.[0] || null }
    },
  }
}

export const sessions = new Map()
// Fake only the external Auth and Storage services. The edge handler performs
// real authorization and executes application SQL, constraints and triggers.
const users = new Map(),
  renew = new Map()
export const images = new Map()
const revoke = (t) => {
  sessions.delete(t)
  for (const [r, k] of renew) if (k === t) renew.delete(r)
}
function issue(user) {
  const access_token = crypto.randomUUID(),
    refresh_token = crypto.randomUUID()
  sessions.set(access_token, user)
  renew.set(refresh_token, access_token)
  return { data: { user, session: { access_token, refresh_token } } }
}
async function addUser({ email, password, identities = [], app_metadata = {} }) {
  const user = { id: crypto.randomUUID(), email, identities, app_metadata }
  await run('insert into auth.users(id) values($1)', [user.id])
  users.set(user.id, { user, password })
  return { data: { user } }
}
export async function providerLogin(provider) {
  const existing = [...users.values()].find(({ user }) =>
    user.identities.some((i) => i.provider === provider),
  )
  if (existing) return issue(existing.user).data.session
  const {
    data: { user },
  } = await addUser({
    email: 'owner@example.invalid',
    identities: [{ provider, identity_data: { name: 'Robin Example', full_name: 'Robin Example' } }],
  })
  return issue(user).data.session
}
const storage = {
  async upload(path, bytes) {
    images.set(path, bytes)
    await run("insert into storage.objects values($1,$2,'market')", [
      path,
      JSON.stringify({ size: bytes.length }),
    ])
    return {}
  },
  getPublicUrl: (path) => ({ data: { publicUrl: supa + '/storage/v1/object/public/market/' + path } }),
  list: async (id) => ({
    data: [...images.keys()].filter((k) => k.startsWith(id + '/')).map((k) => ({ name: k.split('/')[1] })),
  }),
  async remove(keys) {
    for (const k of keys) {
      images.delete(k)
      await run('delete from storage.objects where name=$1', [k])
    }
    return {}
  },
}
export function client() {
  let localToken
  return {
    ...database,
    auth: {
      getUser: async (jwt) => ({ data: { user: sessions.get(jwt) } }),
      async signInWithPassword({ email, password }) {
        const u = [...users.values()].find((x) => x.user.email === email && x.password === password)
        if (!u) return { data: {} }
        const result = issue(u.user)
        localToken = result.data.session.access_token
        return result
      },
      async signOut() {
        revoke(localToken)
      },
      async refreshSession({ refresh_token: r }) {
        const token = renew.get(r),
          u = sessions.get(token)
        if (!u) return { data: {} }
        revoke(token)
        return issue(u)
      },
      admin: {
        signOut: async (token) => revoke(token),
        createUser: addUser,
        getUserById: async (id) => ({ data: { user: users.get(id)?.user } }),
        async updateUserById(id, { password }) {
          users.get(id).password = password
          return {}
        },
        async deleteUser(id) {
          await run('delete from auth.users where id=$1', [id])
          users.delete(id)
          for (const [t, u] of sessions) if (u.id === id) revoke(t)
          return {}
        },
      },
    },
  }
}
export const database = {
  from,
  storage: { from: () => storage },
  rpc: async (fn, vals = {}) => {
    try {
      const arr = Object.values(vals).map((v) =>
        typeof v === 'object' && v !== null && !Array.isArray(v) ? JSON.stringify(v) : v,
      )
      if (fn === 'bb_pick') arr[0] = JSON.stringify(vals.options)
      const args = Object.keys(vals)
        .map((k, i) => ident(k) + '=>$' + (i + 1))
        .join(',')
      if (fn === 'bb_roster') return { data: await run('select * from bb_roster()') }
      const rows = await run('select ' + ident(fn) + '(' + args + ') as value', arr)
      return { data: rows[0].value }
    } catch (error) {
      if (error.message !== 'held') console.error('rpc', fn, error.message)
      return { error }
    }
  },
}
export const away = new Function(
  'matching',
  file('backend/away.js')
    .replace(/^import (\{[^}]*\}) from .*$/m, 'const $1=matching')
    .replaceAll('export function', 'function') + '\nreturn {pairs,packet,outcome,partnerPair,sameSitePair}',
)(matching)
const mod = stripTypeScriptTypes(file('backend/index.ts').replace(/^import \{[^}]*\} from .*$/gm, ''))
export let edge
const globals = {
  fetch: async () => {
    throw Error('External edge requests disabled')
  },
  Deno: { env: { get: (key) => (key === 'SUPABASE_URL' ? supa : 'local') }, serve: (fn) => (edge = fn) },
  createClient: client,
  ...matching,
  ...away,
}
new Function(...Object.keys(globals), mod)(...Object.values(globals))
export const local = (body, t) =>
  edge(
    new Request(market, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) },
      body: JSON.stringify(body),
    }),
  )
export async function post(payload, t, expected = 200) {
  const r = await local(payload, t)
  const data = await r.json()
  assert.equal(r.status, expected, payload.action + ' / ' + r.status + ' ' + (data.error || ''))
  return data
}

export const api = (token, action, args = {}, status = 200) => post({ action, ...args }, token, status)
export async function register(handle, area = 'Ballard', demo = false) {
  const password = crypto.randomUUID()
  const { token, refresh } = await api(null, 'register', { handle, password, area, demo })
  const call = (...args) => api(token, ...args)
  const { account } = await call('browse')
  if (demo)
    await run(
      'update bb_members set profile=profile||\'{"demo":true}\'::jsonb,revision=revision+1 where id=$1',
      [account.id],
    )
  return { handle, password, token, refresh, call, id: account.id }
}
export async function save(u, fn) {
  const {
    account: { profile, revision },
  } = await u.call('browse')
  fn(profile)
  return u.call('save', { profile, revision })
}
export async function list(u, fields = {}, n = 16) {
  const { url } = await u.call('upload', {
    photo: readFileSync(new URL('../../public/photos/' + n + '.jpg', import.meta.url)).toString('base64'),
  })
  const item = {
    id: crypto.randomUUID(),
    title: 'Standing desk',
    cat: 'Furniture',
    method: 'Meet nearby',
    condition: 'Excellent',
    floor: 100,
    value: 200,
    want: 'Espresso machine',
    mode: 'Trade only',
    desc: 'Test listing',
    photos: [url],
    ...fields,
  }
  await save(u, (p) => p.mine.push(item))
  return item
}
