// Restore to an empty, private directory. Never write to the live project.
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { unpack } from '../api/_lib/archive.mjs'
const [source, dir] = process.argv.slice(2)
if (!source || !dir || !process.env.BB_ARCHIVE_KEY)
  throw Error('Provide archive, new directory and BB_ARCHIVE_KEY')
const snapshot = unpack(await readFile(source), process.env.BB_ARCHIVE_KEY)
await mkdir(dir, { mode: 0o700 })
for (const image of snapshot.photos) {
  const path = join(dir, 'market', image.path)
  await mkdir(join(dir, 'market', image.path.split('/')[0]), { recursive: true, mode: 0o700 })
  await writeFile(path, Buffer.from(image.bytes, 'base64'), { flag: 'wx', mode: 0o600 })
  delete image.bytes
}
await writeFile(join(dir, 'snapshot.json'), JSON.stringify(snapshot, null, 2), { flag: 'wx', mode: 0o600 })
console.log('Verified and extracted', snapshot.at, snapshot.photos.length, 'photos')
