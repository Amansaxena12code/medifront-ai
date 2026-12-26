'use client'

import { useEffect, useRef, useState } from 'react'
import { BellRing, Volume2 } from 'lucide-react'
import { postTriage, type Ticket } from '@/lib/api/fastapi'
import ExpressionCamera from './expression-camera'
import VoiceCommands from './voice-commands'
import VoiceInput from './voice-input'

type Props = {
  tickets: Ticket[]
  offline: boolean
  location: string
  onLocation: (text: string) => void
  note: string
  onNote: (text: string) => void
  busy: boolean
  status: string
  error: string
  onHelp: (message: string) => void
  onWalkIn: () => void
}

const greeting = 'नमस्ते! आपको क्या परेशानी है? बोलने के लिए स्पीक हिंदी दबाएँ या यहाँ लिखें।'
const urgentWarning = 'अभी पास के अस्पताल कर्मचारी को बताएं। स्क्रीन पर जवाब का इंतज़ार न करें।'
const field = 'block w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900'

function speak(text: string) {
  if (!window.speechSynthesis || document.hidden) return
  const line = new SpeechSynthesisUtterance(text)
  line.lang = 'hi-IN'
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(line)
}

export default function GuidedReception({
  tickets, offline, location, onLocation, note, onNote, busy, status, error, onHelp, onWalkIn,
}: Props) {
  const [commands, setCommands] = useState(false)
  const [voice, setVoice] = useState(true)
  const [present, setPresent] = useState(false)
  const [hint, setHint] = useState('')
  const [checking, setChecking] = useState(false)
  const [feedback, setFeedback] = useState('')
  const [urgent, setUrgent] = useState(false)
  const [micError, setMicError] = useState('')
  const [share, setShare] = useState(false)
  const [consentAI, setConsentAI] = useState(false)
  const version = useRef(0)
  const announced = useRef(new Map<number, string>())
  const alert = tickets.find(t => t.kind === 'help' || t.kind === 'review')
  const walk = tickets.find(t => t.kind === 'walkin')

  useEffect(() => {
    const quiet = () => { if (document.hidden) window.speechSynthesis?.cancel() }
    document.addEventListener('visibilitychange', quiet)
    return () => {
      version.current++
      document.removeEventListener('visibilitychange', quiet)
      window.speechSynthesis?.cancel()
    }
  }, [])

  useEffect(() => {
    if (offline || !voice || !present) return
    const announce = () => {
      if (document.hidden) return
      const changes: string[] = []
      for (const t of tickets) {
        if ((alert && t.id !== alert.id) || (urgent && !alert)) continue
        const line = t.room ? 'स्टाफ का निर्देश है, ' + t.room
          : t.acknowledged ? 'स्टाफ ने आपकी रिक्वेस्ट देख ली है।'
          : t.counter ? 'आपका काउंटर है ' + t.counter : ''
        if (line && announced.current.get(t.id) !== line) {
          changes.push('टोकन ' + t.id + '। ' + line)
          announced.current.set(t.id, line)
        }
      }
      if (changes.length) speak(changes.join('। '))
    }
    const timer = setTimeout(announce, 500)
    document.addEventListener('visibilitychange', announce)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', announce)
    }
  }, [tickets, offline, voice, present, alert, urgent])

  function change(text: string) {
    version.current++
    setHint('')
    setFeedback('')
    setUrgent(false)
    setMicError('')
    setChecking(false)
    onNote(text)
  }

  function transcript(text: string) {
    change(text)
    const reply = /मदद|इमरजेंसी|एमरजेंसी|help|emergency|madad/i.test(text)
      ? 'मदद के लिए लाल बटन दबाएँ। ' + urgentWarning
      : /ओपीडी|ओ पी डी|अपॉइंटमेंट|बुकिंग|opd|appointment|booking/i.test(text)
        ? 'आज की बुकिंग नीचे देखें और चेक इन दबाएँ।'
        : /काउंटर|टोकन|counter|token/i.test(text)
          ? 'काउंटर के लिए गेट वॉक इन काउंटर दबाएँ।'
          : 'कृपया अपना संदेश जाँच लें। मदद के लिए लाल बटन दबाएँ।'
    setHint(reply)
    if (voice) speak(reply)
  }

  async function assess() {
    if (!note.trim() || checking || !consentAI) return
    const turn = ++version.current
    setChecking(true)
    setFeedback('')
    try {
      const result = await postTriage(note.trim())
      if (turn !== version.current) return
      const flagged = result.priority === 'emergency'
      setUrgent(flagged)
      setFeedback(flagged
        ? 'Urgent review suggested. Tell nearby staff immediately. Use the red button to send a request.'
        : 'Ask staff to review your symptoms. For a scheduled visit, check in below. Otherwise request a walk-in counter.')
      if (voice) speak(flagged ? urgentWarning : 'कृपया स्टाफ से अपनी तकलीफ़ के बारे में बात करें।')
    } catch {
      if (turn === version.current) {
        setFeedback('AI guidance is unavailable. No alert was sent by AI. Speak to staff directly or use the urgent help button.')
        if (voice) speak('ए आई उपलब्ध नहीं है। कृपया स्टाफ से सीधे बात करें।')
      }
    } finally {
      if (turn === version.current) setChecking(false)
    }
  }

  return <div className="space-y-4">
    <div id="request-help" className="scroll-mt-24 flex flex-wrap items-center gap-3">
      <button className="button button-danger" disabled={busy} onClick={() => {
        version.current++
        setChecking(false)
        setFeedback('')
        onHelp(share ? note : '')
        setPresent(true)
        if (voice) speak(urgentWarning)
      }}><BellRing size={16}/>{alert ? 'Update urgent request' : 'Request urgent help'}</button>
      <span className="text-sm">Shares your name and location{share ? ' plus the reviewed message' : ''} with staff.</span>
    </div>
    {error && <p role="alert" className="text-red-800">{error}</p>}
    {status && <p role="status">{status}</p>}
    {alert && <p className="rounded-lg bg-red-50 p-3 text-red-900" role="status">
      #{alert.id} · {alert.acknowledged ? 'Staff acknowledged' : 'Waiting for staff acknowledgement'} {alert.room}
    </p>}
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={voice} onChange={e => {
        setVoice(e.target.checked)
        if (!e.target.checked) window.speechSynthesis?.cancel()
      }}/> Hindi greeting and spoken directions
    </label>
    <VoiceCommands onActive={setCommands}
      token={() => {
        if (walk || alert || urgent || busy || offline || checking) return false
        setPresent(true)
        onWalkIn()
        return true
      }}
      help={() => {
        if (busy || alert) return false
        version.current++
        setChecking(false)
        setFeedback('')
        onHelp('')
        setPresent(true)
        if (voice) speak(urgentWarning)
        return true
      }}
    />
    <ExpressionCamera onStop={() => { setPresent(false); window.speechSynthesis?.cancel() }} onPresence={() => {
      setPresent(true)
      if (voice) speak(greeting)
    }}/>
    <div className="space-y-3 rounded-xl border border-slate-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold" role="status">{present ? 'नमस्ते! आपको क्या परेशानी है?' : 'Tell us what you need'}</h3>
        <button className="button button-outline" onClick={() => { setPresent(true); setVoice(true); speak(greeting) }}>
          <Volume2 size={16}/> Hear greeting
        </button>
      </div>
      <label className="block text-sm">Current location
        <input className={field} value={location} maxLength={80} placeholder="For example, Gate 2" onChange={e => onLocation(e.target.value)} />
      </label>
      <label className="block text-sm">Your message · review before sharing
        <textarea className={field} value={note} rows={2} maxLength={300} placeholder="Speak Hindi or type here" onChange={e => change(e.target.value)} />
      </label>
      {!commands && <VoiceInput onText={transcript} onError={setMicError}/>}
      {hint && <p role="status">{hint}</p>}
      {micError && <p role="alert">{micError}</p>}
      <label className="block text-sm"><input type="checkbox" checked={share} onChange={e => setShare(e.target.checked)}/> Include this message in my urgent request to staff</label>
      <label className="block text-sm"><input type="checkbox" checked={consentAI} onChange={e => setConsentAI(e.target.checked)}/> Allow sending this text to Google Gemini for optional guidance. Demo only, no diagnosis.</label>
      <div className="flex flex-wrap gap-2">
        <button className="button button-primary" disabled={!consentAI || !note.trim() || checking} onClick={assess}>{checking ? 'Checking…' : 'Review with AI'}</button>
        {!walk && !alert && !urgent && <button className="button button-outline" disabled={busy} onClick={() => {setPresent(true); onWalkIn()}}>Get walk-in counter</button>}
      </div>
      <button className="button button-outline" onClick={() => {
        const button = document.querySelector<HTMLButtonElement>('#request-help button')
        button?.scrollIntoView({block:'center'})
        button?.focus()
      }}>Go to urgent help</button>
      {feedback && <p role="alert" className={urgent ? 'font-semibold text-red-800' : 'text-sm'}>{feedback}</p>}
      {walk && !alert && !urgent && <p role="status">Token #{walk.id} · {walk.room || 'Counter ' + walk.counter}</p>}
    </div>
  </div>
}
