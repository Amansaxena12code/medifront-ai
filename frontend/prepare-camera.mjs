import { createHash } from 'node:crypto'
import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('.', import.meta.url))
const dir = join(root, 'public', 'face-runtime')
const digest = '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff'
const valid = bytes => createHash('sha256').update(bytes).digest('hex') === digest
async function prepare() {
  await mkdir(dir, { recursive: true })
  for (const variant of ['internal', 'nosimd_internal']) {
    for (const ext of ['js', 'wasm']) {
      const file = 'vision_wasm_' + variant + '.' + ext
      await copyFile(join(root, 'node_modules/@mediapipe/tasks-vision/wasm', file), join(dir, file))
    }
  }
  const path = join(dir, 'face_landmarker.task')
  if (valid(await readFile(path).catch(() => Buffer.alloc(0)))) return
  const res = await fetch('https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task', { signal: AbortSignal.timeout(20000) })
  const bytes = Buffer.from(await res.arrayBuffer())
  if (!res.ok || !valid(bytes)) throw new Error('Face model verification failed')
  await writeFile(path, bytes)
}
prepare().catch(error => {
  console.warn('Camera unavailable. Retry with node prepare-camera.mjs.', error.message)
  if (process.argv.includes('--strict')) process.exitCode = 1
})
