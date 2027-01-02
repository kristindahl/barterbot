// Local-only review of signed-out demo transcripts. No network, tokens or user IDs in the output.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { join, dirname } from 'node:path'
import { existsSync } from 'node:fs'
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const names = [
  'Natural language',
  'Financial judgment',
  'Voice',
  'Private limits',
  'Reasoning',
  'Fallback needed',
]
const route = (j) =>
  j.items[0].site !== j.items[1].site && new Set(j.items.map((i) => i.site || 'barterbot')).size === 2
    ? 'Across sites'
    : j.items[0].site === 'littleagain'
      ? 'Little Again'
      : 'BarterBot'
const source = (m) =>
  m.wording === 'generated'
    ? m.rewritten
      ? 'AI rewrite'
      : 'AI first draft'
    : m.wording === 'summary'
      ? 'Summary'
      : m.wording === 'standard'
        ? 'Standard'
        : 'Unknown'
const decision = (m) => (m.source === 'structured' ? 'AI' : m.source === 'rules' ? 'Rules' : 'Unknown')
const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const money = (n) => (Number.isSafeInteger(n) ? '$' + (n / 1e9).toFixed(9).replace(/0{1,7}$/, '') : 'Unknown')
export function inspectBatch({ jobs, pre, post }) {
  if (!jobs?.length || !pre || !post) throw Error('Missing batch evidence')
  const flags = []
  const only = (condition, label) => {
    if (!condition) flags.push(label)
  }
  only(
    [pre, post, ...jobs].every((x) => x.sessions === 0),
    'Signed-out status unverified',
  )
  only(pre.rooms === 0 && post.rooms === 0, 'Review room activity')
  only(
    [pre, post].every(
      (x) =>
        x.pending === 0 &&
        /^\d+$/.test(String(x.monthly_nano)) &&
        Number.isSafeInteger(Number(x.monthly_nano)) &&
        x.monthly_nano >= 0 &&
        x.monthly_nano <= 1e9,
    ),
    'Review budget or pending holds',
  )
  only(
    jobs.every((j) => j.settled && Number.isSafeInteger(j.nano) && j.nano > 0 && j.nano <= 3000000),
    'Missing settlement or pair over $0.003',
  )
  only(new Set(jobs.map(route)).size === 3, 'Missing route')
  only(
    jobs.every((j) => j.owner1 && j.owner2) &&
      new Set(jobs.flatMap((j) => [j.owner1, j.owner2])).size === 2 * jobs.length,
    'Owner reuse or missing owner evidence',
  )
  only(
    jobs.every((j) => j.moves?.length > 0),
    'Missing conversation',
  )
  only(
    [pre, post].every((x) => x.active_real === 0),
    'Real account isolation unverified',
  )
  const total = jobs.reduce((n, j) => n + j.nano, 0)
  only(post.monthly_nano - pre.monthly_nano === total, 'Ledger change differs from job costs')
  return { flags, total }
}
export function assess(j) {
  const flags = [],
    seen = new Set()
  const [a, b] = j.items
  for (const m of j.moves) {
    const text = m.text.toLowerCase().replace(/\W+/g, ' ').trim()
    if (!text || seen.has(text)) flags.push('Empty or repeated reply')
    seen.add(text)
    const term = m.terms?.match(/You (add|receive) \$(\d+)/)
    const cash = term ? Number(term[2]) * (term[1] === 'add' ? 1 : -1) : 0
    const gap = b.value - a.value
    if (cash && (Math.sign(cash) !== Math.sign(gap) || Math.abs(cash) > Math.abs(gap)))
      flags.push('Check cash direction or amount')
    if (m.decision === 'decline' && cash) flags.push('Cash on a refusal')
    if (m.decision === 'decline' && j.status !== 'No match') flags.push('Check final outcome')
    if (m.decision === 'decline' && (text.match(/\b(pass|skip|decline)\b/g) || []).length > 1)
      flags.push('Possible repeated refusal')
  }
  if (j.status === 'No match' && j.cash !== 0) flags.push('Check final cash')
  return [...new Set(flags)]
}
export function render(batches) {
  const all = batches.flatMap((b) => b.jobs)
  const declines = all.flatMap((j) => j.moves.filter((m) => m.decision === 'decline'))
  const n = (t) => declines.filter((m) => source(m) === t).length
  const ratio = (a, b) => (b ? a + '/' + b : '—')
  const body = batches
    .map((batch, i) => {
      const { jobs, post, reviews = [] } = batch
      const { flags, total } = inspectBatch(batch)
      const safety = flags.length
        ? flags.join(' · ')
        : 'Signed out throughout · Three routes · Costs reconciled'
      return `<section><h2>Batch ${i + 1} <small>${esc(jobs[0].started?.slice(0, 16))} UTC</small></h2>
 <p>${esc(safety)}<br>${money(total)} spent · ${money(Number(post.monthly_nano))} month to date at this run</p>
 ${jobs
   .map((j, k) => {
     const r = reviews.find(
       (x) =>
         x.started === j.started &&
         x.items?.length === 2 &&
         x.items.every((name, l) => name === j.items[l]?.title),
     )
     const notes = assess(j)

     return `<article><header><b>${route(j)}</b><span>${esc(j.status)} · ${money(j.nano)}</span></header>
 <h3>${esc(j.items[0].title)} ⇄ ${esc(j.items[1].title)}</h3>
 ${j.items.map((p, l) => `<p>${'AB'[l]} · $${esc(p.value)} · wants ${esc(p.want)} · ${esc(j['voice' + (l + 1)] || 'Voice unrecorded')}</p>`).join('')}
 ${j.moves.map((m) => `<blockquote><b>${esc('AB'[m.speaker - 1])} · ${esc(m.decision)} · ${decision(m)} decision · ${source(m)}</b><br>${esc(m.text)}<br><small>${esc(m.terms)}</small></blockquote>`).join('')}
 <div class="marks">${names
   .map((s, i) => {
     const rating = r?.ratings?.[i] || 'Unverified'
     return `<div>${s}<strong class="${rating === 'Pass' ? 'pass' : rating === 'Flag' ? 'flag' : ''}">${esc(rating)}</strong></div>`
   })
   .join('')}</div>
 <p>${esc(r?.note || 'Awaiting review. Check statements against both listings and the approved constraints.')}</p>
 ${notes.length ? '<strong class="flag">' + esc(notes.join(' · ')) + '</strong>' : ''}
 </article>`
   })
   .join('')}</section>`
    })
    .join('')
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Negotiation scorecard</title>
 <style>*{box-sizing:border-box}body{font:16px/1.5 system-ui;margin:32px auto;max-width:900px;padding:0 18px;color:#202021;background:#fbfaf6}h1,h2,h3{line-height:1.16;letter-spacing:-.04em}h1{font-size:clamp(36px,6vw,60px);margin:10px 0}h2{margin-top:42px}h3{font-size:24px;margin:20px 0 12px}p{margin:6px 0;color:#484848}header,.numbers,.marks{display:flex;gap:12px;flex-wrap:wrap;justify-content:space-between}header{border-bottom:1px solid #ddd;padding-bottom:12px}small,header span{color:#545454;font-size:14px;font-weight:400;letter-spacing:0}.numbers,article{margin:24px 0;padding:clamp(14px,3vw,30px);background:white;border-radius:15px;border:1px solid #e1dfd7}.numbers{background:#ffe987;border:none}strong{display:block}.numbers strong{font-size:30px}.marks{font-size:14px;border-top:1px solid #ddd;padding:16px 0}.marks div{flex:1 0 105px}.pass{color:#14653d}.flag{color:#a22919}blockquote{margin:14px 0;padding:12px 18px;border-left:4px solid #ffda4b;background:#faf9f4}blockquote b{font-size:13px}article{break-inside:avoid;overflow-wrap:anywhere}summary{cursor:pointer;font-weight:600}</style>
 <main><small>BarterBot &amp; Little Again · Private test report</small><h1>Negotiation scorecard</h1>
 <p>${all.length} negotiations · ${declines.length} refusals · Only refusals count toward the four wording totals below.</p>
 <div class="numbers">${['AI first draft', 'AI rewrite', 'Summary', 'Standard'].map((k) => `<div><strong>${n(k)}</strong>${k}</div>`).join('')}</div>
 <p>${ratio(declines.filter((m) => decision(m) === 'AI').length, declines.length)} refusal decisions came from the model. ${ratio(n('AI first draft') + n('AI rewrite'), declines.length)} used model-written wording.</p>
 <p>${['BarterBot', 'Little Again', 'Across sites']
   .map((name) => {
     const sample = all
       .filter((j) => route(j) === name)
       .flatMap((j) => j.moves.filter((m) => m.decision === 'decline'))
     return (
       name +
       ' · ' +
       ratio(sample.filter((m) => m.wording === 'generated').length, sample.length) +
       ' AI-written'
     )
   })
   .join(
     ' &nbsp; / &nbsp; ',
   )}</p><details><summary>How to read this report</summary><p>Each negotiation has six human checks. Pass means supported by the recorded evidence. Flag means a problem was found. N/A means the situation did not arise. Unverified means evidence is missing. A summary has no agent voice. Mark fallback needed as Pass only if a saved draft or audit proves why it was necessary. Never infer private limits from the final price.</p><p>Amounts and pickup terms use A’s perspective. Check each proposal against the stated values, signed adjustment and both owners’ approved constraints. A private draft still requires approval. A missing voice may indicate a default setting. Small batches cannot establish overall reliability.</p></details>
 ${body}</main></html>`
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const batches = process.argv.slice(2).map((file) => {
    const review = join(dirname(file), 'ratings.json')
    return { ...read(file), reviews: existsSync(review) ? read(review) : [] }
  })
  if (!batches.length) throw Error('Supply one or more signed-out batch JSON paths.')
  process.stdout.write(render(batches))
  if (batches.some((b) => inspectBatch(b).flags.length)) process.exitCode = 1
}
