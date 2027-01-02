// Run from the project root. Publish the resulting directory as its own Vercel project.
import { mkdir, cp, writeFile, readFile } from 'node:fs/promises'
const out = process.argv[2] || 'dist/little-again'
const write = async (p, s) => writeFile(out + '/' + p, s)
const copy = async (s, d = s) =>
  cp(s, out + '/' + d, {
    recursive: true,
    filter: (p) => !p.endsWith('agent-runner.bundle.js') && !p.endsWith('.DS_Store'),
  })
await mkdir(out + '/public', { recursive: true })
for (const n of 'fonts runtime agents.js exchange.js wishlist.js safety.js review.js social.js matching.js areas.js semantic.js learning.js reputation.js room.js brief.css style.css family.js family.css shop.js shop.css partner.js photo.js credits.html terms.html privacy.html'.split(
  ' ',
))
  await copy('public/' + n)
for (const n of 'members index.html links.json agent-manifest.json littleagain.network.json playroom.jpg'.split(
  ' ',
))
  await copy('little/' + n, 'public/' + n)
await write(
  'public/room.html',
  (await readFile('public/room.html', 'utf8')).replaceAll('BarterBot', 'Little Again'),
)
await copy('little/vercel.json', 'vercel.json')
await write('package.json', JSON.stringify({ private: true, type: 'module', engines: { node: '>=22' } }))
for (const p of ['api/inference/chat/completions.mjs', 'api/_lib/meter.mjs', 'api/_lib/worker.mjs'])
  await copy(p)
await write(
  'api/family.mjs',
  (await readFile('api/family.mjs', 'utf8')).replace(
    "const site = 'barterbot'",
    "const site = 'littleagain'",
  ),
)
for (const page of ['credits', 'privacy', 'terms']) {
  const dest = 'public/' + page + '.html'
  await write(
    dest,
    (await readFile(dest, 'utf8'))
      .replace('← BarterBot', '← Little Again')
      .replaceAll('./#support', 'https://barterbot-market.vercel.app/#support'),
  )
}
for (const file of [
  'demo-access.js',
  'demo-format.js',
  'import.html',
  'import.css',
  'import.js',
  'GrokBot-prompt.txt',
])
  await copy('public/' + file)
const { catalog, photoPath } = await import('../public/demo-format.js')
for (const item of Object.keys(catalog)) await copy('public/' + photoPath(item))
