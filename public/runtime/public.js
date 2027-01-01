// BarterBot public artifact boundary. A redirect may not silently add an origin.
export function checked(raw) {
  const u = new URL(raw)
  if (
    u.username ||
    u.password ||
    !(
      u.protocol === 'https:' ||
      (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname))
    )
  )
    throw Error('Only HTTPS or loopback HTTP is allowed.')
  return u
}
let permitted
export function permitFamily(origin, name) {
  if (!/^https:\/\/[^/]+$/.test(origin) || !['barterbot', 'littleagain'].includes(name))
    throw Error('Invalid partner.')
  permitted = new Set(
    ['/agent-manifest.json', '/links.json', '/' + name + '.network.json', '/api/family'].map(
      (p) => origin + p,
    ),
  )
}
export function disconnectFamily() {
  permitted = undefined
}
// An inspection may authorize a fixed set of public files for one engine.
// Keep this capability local to the caller, separate from marketplace consent.
export function approveFiles(urls, prompt) {
  const files = new Set(urls.map(url => checked(url).href))
  if (!confirm(prompt)) throw Error('Contact denied.')
  return url => {
    const u = checked(url)
    if (!files.has(u.href)) throw Error('Unexpected file in sample network.')
    return readPublic(u)
  }
}
export function artifact(url) {
  const u = checked(url)
  if (
    u.origin !== location.origin &&
    !(permitted
      ? permitted.has(u.href)
      : confirm(
          'Load public agent data from ' + u.origin + '?\n' + u.pathname + '\nNo credentials are sent.',
        ))
  )
    throw Error('Contact denied for ' + u.origin)
  return readPublic(u)
}
function readPublic(u) {
  return fetch(u, {
    redirect: 'error',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(10000),
  })
}
