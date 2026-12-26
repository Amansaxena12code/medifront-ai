'use client'

import { useEffect, useRef, useState } from 'react'
import { Mic, MicOff } from 'lucide-react'

type MicSession = {
  lang: string
  start(): void
  abort(): void
  onerror: (event: {error: string}) => void
  onend: () => void
  onresult: (event: {results: {transcript: string}[][]}) => void
}
type Actions = {
  token: () => boolean
  help: () => boolean
  onActive: (active: boolean) => void
}

export default function VoiceCommands(props: Actions) {
  const [active, setActive] = useState(false)
  const [feedback, setFeedback] = useState('')
  const actions = useRef(props)
  useEffect(() => { actions.current = props }, [props])

  useEffect(() => {
    if (!active) return
    type Constructor = new () => MicSession
    const browser = window as Window & {SpeechRecognition?: Constructor; webkitSpeechRecognition?: Constructor}
    const Speech = browser.SpeechRecognition || browser.webkitSpeechRecognition
    if (!Speech) {
      setActive(false)
      setFeedback('Voice commands unavailable. Use the buttons below or try Chrome.')
      return
    }
    const session = new Speech()
    session.lang = 'hi-IN'
    let stopped = false
    let pending: 'token' | 'help' | null = null
    let expires = 0
    let timer: ReturnType<typeof setTimeout>
    const finish = (message: string) => {
      stopped = true
      setFeedback(message)
      setActive(false)
    }
    const hidden = () => { if (document.hidden) finish('Microphone off.') }
    function listen() {
      if (stopped || document.hidden) return
      if (window.speechSynthesis?.speaking) {
        timer = setTimeout(listen, 350)
        return
      }
      try { session.start() } catch { finish('Microphone unavailable. Try again or use the buttons.') }
    }
    session.onerror = e => {
      if (!stopped && e.error !== 'no-speech') finish('Speech unavailable. Check microphone access or use the buttons.')
    }
    session.onend = () => { if (!stopped) timer = setTimeout(listen, 400) }
    session.onresult = e => {
      if (stopped || document.hidden || window.speechSynthesis?.speaking) return
      const words = e.results[0][0].transcript.trim().toLowerCase().replace(/[.!?।]+$/, '').trim()
      if (/^(stop|cancel|रुको|बंद करो|कैंसल|रद्द करो)$/.test(words)) return finish('Voice commands stopped.')
      if (/^(confirm|कन्फर्म|कंफर्म|पुष्टि करो|हां भेजो|हाँ भेजो)$/.test(words)) {
        if (!pending || Date.now() > expires) return setFeedback('Nothing pending. Say a command again.')
        const sent = actions.current[pending]()
        finish(sent ? 'Check the request status above.' : 'Action unavailable. Check your existing tickets.')
        return
      }
      pending = null
      if (/^(मेरा |मेरी |show |open )?(appointment|appointments|अपॉइंटमेंट|अपॉइंटमेंट्स|बुकिंग|booking)( खोलो| दिखाओ| dikhao)?$/.test(words)) {
        finish('Opening appointments…')
        window.location.assign('/patient/dashboard?view=appointments')
        return
      }
      if (/^(ओपीडी|ओ पी डी|opd|चेक इन|check in)( दिखाओ| खोलो)?$/.test(words)) {
        document.getElementById('today-bookings')?.scrollIntoView({block:'center'})
        setFeedback('Today’s bookings shown. Choose your appointment to check in.')
        return
      }
      if (/^(मुझे |मेरा |mujhe )?(token|counter|टोकन|काउंटर)( चाहिए| दो| लो| लेना है| chahiye)?$/.test(words)) pending = 'token'
      if (/^(मुझे |mujhe )?(help|madad|मदद|हेल्प|emergency|इमरजेंसी)( चाहिए| करो| बुलाओ| chahiye)?$/.test(words)) pending = 'help'
      if (!pending) return setFeedback('Command not recognised. Try “booking dikhao”, “token” or “madad”.')
      expires = Date.now() + 15000
      setFeedback((pending === 'help' ? 'Send urgent help with name and location only? Tell nearby staff immediately.' : 'Request a walk-in token?') + ' Say “confirm” within 15 seconds or “cancel”.')
    }
    actions.current.onActive(true)
    window.speechSynthesis?.cancel()
    document.addEventListener('visibilitychange', hidden)
    const timeout = setTimeout(() => finish('Microphone off after 60 seconds.'), 60000)
    listen()
    return () => {
      stopped = true
      clearTimeout(timer)
      clearTimeout(timeout)
      document.removeEventListener('visibilitychange', hidden)
      session.abort()
      actions.current.onActive(false)
    }
  }, [active])

  return <section className="space-y-2 rounded-xl border border-teal-200 bg-teal-50 p-4 text-teal-950">
    <button type="button" className="button button-primary" onClick={() => {
      if (!active && !window.confirm('Listen for commands for up to 60 seconds? Your browser may send audio to its speech provider. Use in a private setting.')) return
      setFeedback(active ? 'Microphone off.' : 'Listening for a command…')
      setActive(!active)
    }}>{active ? <><MicOff size={16}/> Stop listening</> : <><Mic size={16}/> Start voice commands</>}</button>
    <p className="text-sm">Say “Booking dikhao”, “OPD”, “Token”, “Madad” or “Cancel”. Use Speak Hindi below for dictation.</p>
    <strong className="block text-sm" role="status">{feedback}</strong>
  </section>
}
