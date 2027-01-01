export const endpoint = 'https://project-ref.invalid/functions/v1/market'
const key = 'bb-session'
let refresh
export const token = () => JSON.parse(sessionStorage.getItem(key) || '{}').token
export function login(value) {
  sessionStorage.setItem(key, JSON.stringify(value))
}
export function clearSession() {
  sessionStorage.removeItem(key)
}
export async function request(data, retry = true) {
  const guest =
    (data.action === 'browse' && data.publicOnly === true) ||
    ['login', 'register', 'refresh', 'recover', 'support'].includes(data.action)
  const t = !guest && token()
  let response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(t ? { authorization: 'Bearer ' + t } : {}) },
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(25000),
      credentials: 'omit',
      redirect: 'error',
    })
  } catch {
    const write = [
      'recoveryCode',
      'recover',
      'deleteAccount',
      'review',
      'support',
      'reportRoom',
      'reportListing',
      'create',
      'save',
      'profile',
      'approve',
      'withdraw',
      'receive',
      'message',
      'answerDetail',
      'stopQuestion',
      'issue',
      'resolve',
      'upload',
    ].includes(data.action)
    const err = Error(
      write
        ? 'Connection lost. The outcome is unknown. Refresh and check before retrying.'
        : 'Connection lost. Refresh before trying again.',
    )
    err.unknown = write
    throw err
  }
  if (response.status === 401 && retry && t) {
    refresh ??= request(
      { action: 'refresh', refresh: JSON.parse(sessionStorage.getItem(key)).refresh },
      false,
    )
      .then(login)
      .finally(() => {
        refresh = null
      })
    await refresh
    return request(data, false)
  }
  const value = await response.json()
  if (!response.ok) {
    if (response.status === 401) clearSession()
    throw Error(value.error || 'Please try again.')
  }
  return value
}
export const roomURL = (id) => new URL('room.html#' + id, location.href).href
export async function create(items, names, window, adjustment = 0, awayKey = '') {
  return (
    await request({
      action: 'create',
      ...(awayKey ? { awayKey } : {}),
      ...tradeData(items, window, adjustment),
    })
  ).id
}
export function checkTrade(items, window, adjustment = 0, awayKey = '') {
  return request({
    action: 'checkTrade',
    ...(awayKey ? { awayKey } : {}),
    ...tradeData(items, window, adjustment),
  })
}
function tradeData(items, window, adjustment) {
  return {
    adjustment,
    window,
    ids: items.map((p) => p.id),
    terms: items.map((p) =>
      JSON.stringify([
        p.title,
        p.value,
        p.desc,
        p.method,
        p.want,
        p.photos,
        p.area,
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
    ),
  }
}
