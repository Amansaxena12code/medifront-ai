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
      const source = join(root, 'node_modules/@mediapipe/tasks-vision/wasm', file)
      const target = join(dir, file)
      if (ext === 'wasm') {
        await copyFile(source, target)
        continue
      }
      // Emscripten maps native stderr to console.error, including TFLite startup info.
      // Only adjust this runtime's local logger. Keep all other diagnostics intact.
      const js = await readFile(source, 'utf8')
      const binding = 'var err=console.error.bind(console);'
      if (js.split(binding).length !== 2) throw new Error('Unexpected MediaPipe logger in ' + file)
      const logger = `var err=function(...args){
        if(args.length===1 && typeof args[0]==='string' &&
           args[0].trim()==='INFO: Created TensorFlow Lite XNNPACK delegate for CPU.') {
          console.info(...args);
        } else {
          console.error(...args);
        }
      };`
      await writeFile(target, js.replace(binding, logger))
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
