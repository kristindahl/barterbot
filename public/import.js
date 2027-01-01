import { endpoint, token, request } from './exchange.js'
import { validate, photoPath, username, maxSize } from './demo-format.js'
const $ = (id) => document.getElementById(id)
const little = location.hostname.startsWith('little-again')
document.body.classList.toggle('little', little)
$('home').textContent = little ? '← Little Again' : '← BarterBot'
let file,
  stamp,
  existing,
  logins,
  busy = false
async function call(action, data = {}, retry = true) {
  if (!token()) throw Error('Sign in on this site, then open Import demo accounts from your account menu.')
  const r = await fetch(new URL('demo-import', endpoint), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() },
    body: JSON.stringify({ action, ...data }),
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(45000),
  })
  if (retry && [401, 403].includes(r.status)) {
    await request({ action: 'browse' })
    return call(action, data, false)
  }
  const result = await r.json()
  if (!r.ok) throw Error(result.error || 'Sign in with your operator account.')
  return result
}
const add = (parent, tag, text) => {
  const child = document.createElement(tag)
  child.textContent = text
  parent.append(child)
  return child
}
function card(o, index) {
  const handle = username(file.batch, o)
  const row = add($('people'), 'details', '')
  row.open = index === 0
  add(
    row,
    'summary',
    o.name +
      ' · @' +
      handle +
      ' · ' +
      o.city +
      ' · ' +
      o.listings.length +
      ' listings' +
      (existing.has(handle) ? ' · Already imported' : ''),
  )
  add(row, 'p', o.bio)
  add(
    row,
    'small',
    [o.voice, o.style, o.hours, o.radius + ' mi', o.cash ? 'Cash limit $' + o.cash : 'No cash'].join(' · '),
  )
  for (const p of o.listings) {
    const item = add(row, 'article', ''),
      pic = add(item, 'img', '')
    pic.alt = ''
    pic.loading = 'lazy'
    pic.src = photoPath(p.item)
    const info = add(item, 'div', '')
    add(
      info,
      'small',
      (p.site === 'barterbot' ? 'BarterBot' : 'Little Again') +
        ' · ' +
        [p.size, p.condition].filter((x) => x !== 'N/A').join(' · '),
    )
    add(info, 'strong', p.title + ' · $' + p.value)
    add(info, 'p', p.details)
    add(info, 'p', 'Wants ' + p.want + ' · Private minimum $' + p.minimum)
  }
}
function controls() {
  const ready = !busy && !!file
  $('pick').disabled = busy
  $('save').disabled = !ready || !!logins
  $('confirm').disabled = !ready
  $('publish').disabled = !ready || !logins || $('confirm').value !== 'IMPORT ' + file.batch
  $('remove').disabled = !ready || !existing.size || $('confirm').value !== 'REMOVE ' + file.batch
}
async function preview(data) {
  const counts = validate(data)
  const result = await call('preview', { file: data })
  file = data
  stamp = result.stamp
  existing = new Set(result.existing)
  $('people').replaceChildren()
  $('confirm').value = ''
  logins = null
  const count = file.owners.length - existing.size
  $('totals').textContent = file.batch + ' · ' + file.owners.length + ' owners'
  $('summary').textContent =
    counts.barterbot +
    ' BarterBot listings · ' +
    counts.littleagain +
    ' Little Again listings · ' +
    count +
    ' new accounts'
  file.owners.forEach(card)
  $('save').hidden = $('publish').hidden = count === 0
  $('remove').hidden = !existing.size
  $('help').textContent =
    (count
      ? 'Save the new passwords privately. Keep the original JSON file to retry or remove this batch. Type IMPORT ' +
        file.batch +
        ' to publish ' +
        count +
        (count === 1 ? ' new account. ' : ' new accounts. ')
      : '') +
    (existing.size
      ? 'Type REMOVE ' +
        file.batch +
        ' to permanently delete the ' +
        existing.size +
        (existing.size === 1 ? ' matching demo account' : ' matching demo accounts') +
        ', including all photos and edits on both sites.'
      : '')
  $('preview').hidden = false
}
$('pick').onchange = async (e) => {
  const input = e.target.files[0]
  if (!input) return
  $('preview').hidden = true
  $('notice').textContent = $('progress').textContent = ''
  file = null
  logins = null
  busy = true
  controls()
  try {
    if (input.size > maxSize) throw Error('Choose a JSON file smaller than 220 KB.')
    await preview(JSON.parse(await input.text()))
  } catch (e) {
    $('notice').textContent = e.message
  } finally {
    busy = false
    controls()
    $('pick').value = ''
  }
}
$('save').onclick = () => {
  const entries = file.owners.map((o) => username(file.batch, o)).filter((h) => !existing.has(h))
  logins = Object.fromEntries(
    entries.map((h) => [
      h,
      Array.from(crypto.getRandomValues(new Uint8Array(24)), (v) => v.toString(16).padStart(2, '0')).join(''),
    ]),
  )
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(logins, null, 2)], { type: 'application/json' }))
  a.download = file.batch + '-private-logins.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  $('help').textContent =
    'Check that your private login file downloaded. Never send it to GrokBot. ' + $('help').textContent
  controls()
}
$('confirm').oninput = controls
async function run(action) {
  if (busy) return
  const remove = action === 'remove'
  if (remove && !confirm('Permanently remove ' + existing.size + ' demo accounts from both sites?')) return
  busy = true
  controls()
  $('notice').textContent = ''
  let done = 0
  const selected = file.owners
    .map((o, index) => ({ handle: username(file.batch, o), index }))
    .filter(({ handle }) => existing.has(handle) === remove)
  try {
    for (const { handle, index } of selected) {
      $('progress').textContent =
        (remove ? 'Removing' : 'Importing') + ' @' + handle + ' · ' + (done + 1) + ' of ' + selected.length
      const r = await call(action, {
        file,
        stamp,
        index,
        confirm: $('confirm').value,
        ...(remove ? {} : { password: logins[handle] }),
      })
      if (!['removed', 'created'].includes(r.status))
        throw Error('The batch changed. Check which accounts already exist.')
      done++
    }
    $('progress').textContent =
      done +
      (done === 1 ? ' account ' : ' accounts ') +
      (remove ? 'removed.' : 'imported. Keep your login file private.')
  } catch (e) {
    $('progress').textContent = done + ' completed. ' + e.message + ' Check the preview before retrying.'
  } finally {
    $('preview').hidden = true
    try {
      await preview(file)
    } catch (e) {
      $('notice').textContent = e.message + ' Select the original file again.'
    }
    busy = false
    controls()
    $('progress').scrollIntoView({ block: 'nearest' })
  }
}
$('publish').onclick = () => run('create')
$('remove').onclick = () => run('remove')
window.addEventListener('beforeunload', (e) => {
  if (busy) {
    e.preventDefault()
    e.returnValue = true
  }
})
try {
  await call('access')
  $('access').hidden = true
  $('workspace').hidden = false
} catch (e) {
  $('access').textContent = e.message
}
