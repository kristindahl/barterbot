import { endpoint, token } from './exchange.js'
// Only ask when someone opens their account menu. Every server action rechecks access.
export async function showImporter(link) {
  const session = token()
  if (!link || !session) return
  try {
    const response = await fetch(new URL('demo-import', endpoint), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session },
      body: JSON.stringify({ action: 'access' }),
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    })
    if (response.ok && (await response.json()).ok === true && token() === session && link.isConnected)
      link.hidden = false
  } catch {
    // Optional admin tools should never block the account menu.
  }
}
