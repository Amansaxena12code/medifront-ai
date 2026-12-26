'use client'

import { useEffect, useRef, useState } from 'react'
import { Camera, CameraOff, ScanFace } from 'lucide-react'
import type { FaceLandmarker } from '@mediapipe/tasks-vision'

const measures = [
  ['Brows raised', 'browInnerUp'],
  ['Brows drawn down', 'browDownLeft', 'browDownRight'],
  ['Eyes closed', 'eyeBlinkLeft', 'eyeBlinkRight'],
  ['Mouth open', 'jawOpen'],
  ['Smile movement', 'mouthSmileLeft', 'mouthSmileRight'],
]

export default function ExpressionCamera({onPresence, onStop}: {onPresence: () => void; onStop: () => void}) {
  const closed = useRef(onStop)
  useEffect(() => { closed.current = onStop }, [onStop])
  const presence = useRef(onPresence)
  useEffect(() => { presence.current = onPresence }, [onPresence])
  const [box, setBox] = useState<React.CSSProperties | null>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [enabled, setEnabled] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [scores, setScores] = useState<number[]>([])

  useEffect(() => {
    if (!enabled) return
    const preview = video.current!
    let cancelled = false
    let stream: MediaStream | undefined
    let model: FaceLandmarker | undefined
    let timer: ReturnType<typeof setTimeout>
    let last = -1
    let consecutive = 0
    let greeted = false
    const stop = () => setEnabled(false)
    const visibility = () => { if (document.hidden) stop() }
    const fail = (reason: unknown) => {
      if (cancelled) return
      const name = reason instanceof DOMException ? reason.name : ''
      setError(name === 'NotAllowedError' ? 'Camera permission denied. Allow camera access in site settings and retry.'
        : name === 'NotReadableError' ? 'Camera busy. Stop other camera apps or Vision Monitor and retry.'
        : name === 'NotFoundError' ? 'No webcam found. Connect one and retry.'
        : 'Camera or model unavailable. Run node prepare-camera.mjs in frontend and retry.')
      stop()
    }
    function tick() {
      if (cancelled || !model) return
      try {
        if (preview.readyState >= 2 && preview.currentTime !== last) {
          last = preview.currentTime
          const result = model.detectForVideo(preview, performance.now())
          const faces = result.faceBlendshapes
          if (faces.length !== 1) {
            consecutive = 0
            setBox(null)
            setStatus(faces.length ? 'Only one person should be in view' : 'Looking for a face anywhere in view')
            setScores([])
          } else {
            const points = result.faceLandmarks[0]
            if (points?.length) {
              const xs = points.map(p => p.x)
              const ys = points.map(p => p.y)
              const left = Math.max(0, Math.min(...xs) - 0.025)
              const right = Math.min(1, Math.max(...xs) + 0.025)
              const top = Math.max(0, Math.min(...ys) - 0.035)
              const bottom = Math.min(1, Math.max(...ys) + 0.035)
              setBox({left: (1-right)*100+'%', top: top*100+'%',
                width: (right-left)*100+'%', height: (bottom-top)*100+'%'})
            }
            consecutive++
            if (!greeted && consecutive >= 4) {
              greeted = true
              presence.current()
            }
            const values = new Map(faces[0].categories.map(c => [c.categoryName, c.score]))
            setScores(measures.map(([, ...keys]) => Math.round(
              keys.reduce((total, key) => total + (values.get(key) ?? 0), 0) * 100 / keys.length
            )))
            setStatus('One person in view')
          }
        }
        timer = setTimeout(tick, 85)
      } catch (e) { fail(e) }
    }
    async function start() {
      setStatus('Waiting for permission…')
      setScores([])
      setBox(null)
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } }, audio: false,
      })
      if (cancelled) { media.getTracks().forEach(t => t.stop()); return }
      stream = media
      media.getVideoTracks()[0].onended = stop
      preview.srcObject = media
      await preview.play()
      if (cancelled) return
      setStatus('Loading local ML model…')
      const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision')
      const files = await FilesetResolver.forVisionTasks('/face-runtime')
      if (cancelled) return
      const detector = await FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/face-runtime/face_landmarker.task', delegate: 'CPU' },
        runningMode: 'VIDEO', numFaces: 2, minFaceDetectionConfidence: 0.45, minTrackingConfidence: 0.45, outputFaceBlendshapes: true,
      })
      if (cancelled) { detector.close(); return }
      model = detector
      tick()
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', stop)
    void start().catch(fail)
    return () => {
      cancelled = true
      closed.current()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', stop)
      stream?.getTracks().forEach(t => t.stop())
      preview.srcObject = null
      model?.close()
    }
  }, [enabled])

  return <section aria-label="Expression camera" className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-slate-900">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <ScanFace className="text-blue-700" size={26}/>
        <div><h3 className="font-bold">Camera welcome</h3>
          <p className="text-sm text-slate-600">Start for a Hindi greeting when one face is in view. No audio recording by the camera.</p>
        </div>
      </div>
      <button type="button" className={enabled ? 'button button-outline' : 'button button-primary'}
        onClick={() => { setError(''); setEnabled(!enabled) }}>
        {enabled ? <><CameraOff size={17}/> Stop camera</> : <><Camera size={17}/> Start camera</>}
      </button>
    </div>
    {enabled && <div className="mt-4 grid items-center gap-5 md:grid-cols-2">
      <div className="relative overflow-hidden rounded-xl">
        <video ref={video} muted playsInline autoPlay aria-label="Local camera preview" className="block h-auto w-full" style={{transform:'scaleX(-1)'}}/>
        {box && <div aria-hidden="true" data-face-box className="pointer-events-none absolute rounded-2xl border-2 border-teal-300 transition-all duration-100" style={box}/>}
      </div>
      <div className="space-y-2">
        <p role="status" className="text-sm font-semibold text-blue-900">{status}</p>
        {scores.length > 0 && measures.map(([label], i) => <div key={label}>
          <div className="flex justify-between text-sm"><span>{label}</span><span>{scores[i]} / 100</span></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-blue-100"><div className="h-full rounded-full bg-blue-600" style={{width:scores[i]+'%'}}/></div>
        </div>)}
      </div>
    </div>}
    {error && <p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
    <p className="mt-3 text-sm text-slate-700">Video stays on this device. Face movements do not determine pain or urgency.</p>
  </section>
}
