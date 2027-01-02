import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const files = [
  'agent',
  'durable',
  'gateway',
  'market',
  'meter',
  'e2e/import',
  'e2e/flows',
  'e2e/cash',
  'e2e/ui',
  'e2e/family',
  'e2e/member',
  'e2e/wishlist',
  'e2e/trust',
  'e2e/partner',
  'e2e/clarification',
]
if (process.argv.includes('--reference')) files.push('reference')
const result = spawnSync(
  process.execPath,
  [
    '--test',
    '--test-concurrency=1',
    '--test-reporter=spec',
    ...files.map((name) => 'tests/' + name + '.mjs'),
  ],
  { cwd: fileURLToPath(new URL('../../', import.meta.url)), stdio: 'inherit' },
)
if (result.error) throw result.error
process.exitCode = result.status ?? 1
