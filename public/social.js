// Only advertise providers actually enabled in this project's Supabase Auth settings.
import { request, login, clearSession } from './exchange.js'
const auth = 'https://project-ref.invalid/auth/v1'
const apikey = 'YOUR_SUPABASE_PUBLISHABLE_KEY'
const labels = { google: 'Google', facebook: 'Facebook', x: 'X', twitter: 'X' }
export const providers = fetch(auth + '/settings', { headers: { apikey } })
  .then((r) => r.json())
  .then(({ external: e }) => Object.entries(labels).filter(([k]) => e[k] && !(k === 'twitter' && e.x)))
  .catch(() => [])
const encode = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
export async function social(provider) {
  if (!(await providers).some(([k]) => k === provider)) return
  const verifier = encode(crypto.getRandomValues(new Uint8Array(48)))
  sessionStorage.setItem('bb-pkce', verifier)
  const code_challenge = encode(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  location.assign(
    auth +
      '/authorize?' +
      new URLSearchParams({
        provider,
        redirect_to: location.origin + '/',
        code_challenge,
        code_challenge_method: 's256',
      }),
  )
}
export let socialError = ''
const params = new URLSearchParams(location.search)
const code_verifier = sessionStorage.getItem('bb-pkce')
if (code_verifier && (params.has('code') || params.has('error') || location.hash.includes('error='))) {
  history.replaceState(null, '', '/')
  sessionStorage.removeItem('bb-pkce')
  try {
    if (!params.has('code')) throw Error()
    const r = await fetch(auth + '/token?grant_type=pkce', {
      method: 'POST',
      headers: { apikey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ auth_code: params.get('code'), code_verifier }),
    })
    const d = await r.json()
    if (!r.ok || !d.access_token) throw Error()
    login({ token: d.access_token, refresh: d.refresh_token })
    await request({ action: 'social' })
  } catch {
    clearSession()
    socialError = 'Social sign-in did not finish. Sign in again.'
  }
}
