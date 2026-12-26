'use client'

import { useEffect, useRef, useState } from 'react'
import { Mic } from 'lucide-react'

type Dictation = {
  lang: string
  onresult: (e: {results: {transcript: string}[][]}) => void
  onerror: () => void
  onend: () => void
  start(): void
  abort(): void
}

export default function VoiceInput({onText, onError}: {onText: (text: string) => void; onError: (message: string) => void}) {
  const [listening, setListening] = useState(false)
  const mic = useRef<Dictation | null>(null)
  useEffect(() => () => mic.current?.abort(), [])
  function dictate() {
    const browser = window as Window & {SpeechRecognition?: new () => Dictation; webkitSpeechRecognition?: new () => Dictation}
    const Speech = browser.SpeechRecognition || browser.webkitSpeechRecognition
    if (!Speech) return onError('Voice input is unavailable. Please type or ask staff.')
    if (!window.confirm('Your browser may send audio to its speech provider. Avoid personal details. Continue?')) return
    window.speechSynthesis?.cancel()
    const recognition = new Speech()
    mic.current = recognition
    recognition.lang = 'hi-IN'
    recognition.onresult = e => onText(e.results[0][0].transcript.slice(0,300))
    recognition.onerror = () => onError('Could not hear you. Type your message or ask staff directly.')
    recognition.onend = () => setListening(false)
    setListening(true)
    try { recognition.start() } catch { setListening(false); onError('Please type your message.') }
  }

  return <button type="button" className="button button-outline" disabled={listening} onClick={dictate}>
    <Mic size={16}/>{listening ? 'Listening...' : 'Speak Hindi'}
  </button>
}
