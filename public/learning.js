import { categories, defaultsForAgent, similarItem } from './matching.js'
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const empty = () => ({ skip: [], less: [] })
export function lessons(agent) {
  const m = agent?.memory ?? empty()
  return [
    ...(m.below
      ? [{ label: 'Keep my cash contribution below $' + m.below, remove: (n) => delete n.below }]
      : []),
    ...(m.patterns || []).map((rule, i) => ({
      pattern: i,
      prefer: rule.prefer,
      label: (rule.prefer ? 'Prioritize items like “' : 'Skip items like “') + rule.title + '”',
      remove: (n) => n.patterns.splice(i, 1),
    })),
    ...m.skip.map(({ id, title }) => ({
      label: 'Skip “' + title + '”',
      remove: (n) => (n.skip = n.skip.filter((x) => x.id !== id)),
    })),
    ...m.less.map((cat) => ({
      label: 'Lower priority for ' + cat,
      remove: (n) => (n.less = n.less.filter((x) => x !== cat)),
    })),
  ]
}
export function flip(agent, index) {
  const rule = lessons(agent)[Number(index)]
  if (rule?.pattern == null) throw Error('Reopen your preferences.')
  const memory = structuredClone(agent.memory)
  memory.patterns[rule.pattern].prefer = !rule.prefer
  return { ...agent, memory }
}
export function flipButton(rule, i) {
  return rule.pattern == null
    ? ''
    : '<button type="button" class="wish-action" data-do="flip:' +
        i +
        '">' +
        (rule.prefer ? 'Skip similar' : 'Prioritize similar') +
        '</button>'
}
export function forget(agent, index) {
  const memory = structuredClone(agent.memory)
  if (index === 'all') return { ...agent, memory: empty() }
  lessons(agent)[Number(index)].remove(memory)
  return { ...agent, memory }
}
export function rememberSimilar(agent = defaultsForAgent(), item, prefer) {
  if (!categories.includes(item.cat) || !similarItem(item, item))
    throw Error('Choose an item with a more specific title.')
  const memory = structuredClone(agent.memory ?? empty())
  const patterns = (memory.patterns || []).filter((r) => !similarItem(r, item))
  if (patterns.length >= 20) throw Error('Remove a preference in My agent before adding another.')
  memory.patterns = [{ title: item.title, cat: item.cat, prefer }, ...patterns]
  return { ...agent, memory }
}
// Only an explicit choice changes preferences. No reason or model transcript is saved.
export function teach(dialog, item, paying, save, privateDraft = false) {
  if (!item?.id) return
  const choices = [
    ['skip', 'Skip “' + item.title + '” in future searches'],
    ...(categories.includes(item.cat) && similarItem(item, item)
      ? [['similar', 'Skip similar listings in ' + item.cat + ' based on the title']]
      : []),
    ...(categories.includes(item.cat) ? [['less', 'Show me fewer suggestions from ' + item.cat]] : []),
    ...(paying > 0 ? [['below', 'Keep my cash contribution below $' + paying]] : []),
  ]
  dialog.className = 'learning'
  dialog.innerHTML = `<div class="overline">${privateDraft ? 'Declined privately' : 'Trade declined'}</div>
 <h2>What should I remember?</h2>
 <p>Only you can see these preferences. They guide future searches, including while you’re away.</p>
 <form id="teach-agent">${choices.map(([k, label]) => `<label class="check"><input type="checkbox" name="${k}">${esc(label)}</label>`).join('')}
 <small>You can undo any choice in My agent.</small>
 <div role="alert"></div>
 <button class="primary wide" disabled>Save preferences</button>
 <button type="button" class="outline wide">Just this once</button></form>`
  dialog.showModal()
  const form = dialog.querySelector('form')
  form.querySelector('[type=button]').onclick = () => dialog.close()
  form.onchange = () => (form.querySelector('.primary').disabled = !form.querySelector('input:checked'))
  form.onsubmit = async (event) => {
    event.preventDefault()
    if (form.inert) return
    const data = new FormData(form)
    if (![...data.keys()].length) return
    form.inert = true
    try {
      await save((agent = defaultsForAgent()) => {
        const m = structuredClone(agent.memory ?? empty())
        if (data.has('skip') && !m.skip.some((x) => x.id === item.id)) {
          if (m.skip.length >= 30) throw Error('Remove a skipped listing in My agent before adding another.')
          m.skip.push({ id: item.id, title: item.title })
        }
        if (data.has('less') && !m.less.includes(item.cat)) m.less.push(item.cat)
        if (data.has('below')) m.below = Math.min(m.below ?? paying, paying)
        return data.has('similar')
          ? rememberSimilar({ ...agent, memory: m }, item, false)
          : { ...agent, memory: m }
      })
      dialog.close()
    } catch (err) {
      form.querySelector('[role=alert]').textContent = 'Declined. Preferences weren’t saved. ' + err.message
    } finally {
      form.inert = false
    }
  }
}
