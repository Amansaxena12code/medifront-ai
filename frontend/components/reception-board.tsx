'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { watchBoard } from "@/lib/api/watch-board"
import GuidedReception from './guided-reception'
import VoiceInput from './voice-input'
import { BellRing, Volume2 } from 'lucide-react'
import { arrive, handleTicket, receptionBoard, type ReceptionBoard, type Ticket } from '@/lib/api/fastapi'
import type { UserRole } from '@/lib/auth/server'

const labels = {help: 'Urgent help requested', review: 'AI flag · staff review needed', walkin: 'Walk-in', opd: 'OPD · checked in'}
const urgent = (t: Ticket) => t.kind === 'help' || t.kind === 'review'
const message = (e: unknown) => e instanceof Error ? e.message : 'Request failed. Please contact staff.'
const field = 'rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 min-w-0'

export default function Reception({role, camera = false}: {role: UserRole; camera?: boolean}) {
  const patient = role === 'patient'
  const [data, setData] = useState<ReceptionBoard>({tickets: [], bookings: []})
  const [location, setLocation] = useState('')
  const [note, setNote] = useState('')
  const [rooms, setRooms] = useState<Record<number,string>>({})
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [offline, setOffline] = useState('')
  const seq = useRef(0)
  const refresh = useCallback(async () => {
    const n = ++seq.current
    try {
      const next = await receptionBoard()
      if (n === seq.current) { setData(next); setOffline('') }
    } catch (e) {
      if (n === seq.current) setOffline('Updates unavailable. Information may be stale. ' + message(e))
    }
  }, [])

  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    async function tick() {
      await refresh()
      if (!stopped) timer = setTimeout(tick, 6000)
    }
    const disconnect = watchBoard(refresh)
    void tick()
    window.addEventListener('reception-update', refresh)
    return () => {
      disconnect()
      stopped = true
      clearTimeout(timer)
      window.removeEventListener('reception-update', refresh)
    }
  }, [refresh])

  async function submit(send: () => Promise<{id: number}>, text: string) {
    if (busy) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const result = await send()
      setStatus('Ticket #' + result.id + ' · ' + text)
    } catch (e) {
      setError('Could not confirm the request. ' + message(e))
    } finally {
      setBusy(false)
      void refresh()
    }
  }

  const sound = useRef<AudioContext | null>(null)
  const [audible, setAudible] = useState(false)
  const previous = useRef(new Set<number>())
  function chime() {
    const ctx = sound.current
    if (!ctx || ctx.state !== 'running') return
    const tone = ctx.createOscillator()
    const gain = ctx.createGain()
    tone.frequency.value = 780
    gain.gain.setValueAtTime(0.08, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55)
    tone.connect(gain).connect(ctx.destination)
    tone.start()
    tone.stop(ctx.currentTime + 0.55)
  }
  useEffect(() => () => { void sound.current?.close(); sound.current = null }, [])
  useEffect(() => {
    const current = data.tickets.filter(urgent).map(t=>t.id)
    if (!patient && audible && current.some(id=>!previous.current.has(id))) chime()
    previous.current = new Set(current)
  }, [data, patient, audible])
  const alerts = data.tickets.filter(urgent)
  const place = location.trim() || 'Location not provided'
  return <section className="panel mb-5 space-y-4 p-5" aria-label="Live reception">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-bold">{patient ? (camera ? 'AI Receptionist' : 'Check in or request help') : 'Live reception desk'}</h2>
      <button className="button button-outline" onClick={refresh}>Refresh</button>
    </div>
    {patient && data.staff_configured === false && (
      <p role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-950">Demo only. No staff account is configured. Tickets can be saved, but no one can respond here. Speak to staff in person.</p>
    )}
    {patient ? <>
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-950">
        <strong>Need urgent help? Tell nearby hospital staff immediately.</strong>
        <p className="mb-3 text-sm">Do not wait for a screen reply. This demo does not call emergency services.</p>
        {!camera && <div className="flex flex-wrap gap-2">
          <input className={field} aria-label="Current location" placeholder="Where are you? e.g. Gate 2" value={location} maxLength={80} onChange={e => setLocation(e.target.value)} />
          <input className={field + ' flex-1'} aria-label="Message for staff" placeholder="Optional message for staff" value={note} maxLength={300} onChange={e => setNote(e.target.value)} />
          <VoiceInput onText={setNote} onError={setError} />
          <button className="button button-danger" disabled={busy} onClick={() => submit(() => arrive('help', place, note), 'Request recorded. Check below for staff acknowledgement.')}>
            <BellRing size={16}/>{alerts.length ? 'Update urgent request' : 'Request urgent help'}
          </button>
        </div>}
      </div>
      {camera && <GuidedReception tickets={data.tickets} offline={!!offline} location={location}
        onLocation={setLocation} note={note} onNote={setNote} busy={busy} status={status} error={error}
        onHelp={message => submit(() => arrive('help', place, message), 'Request recorded. Check staff acknowledgement below.')}
        onWalkIn={() => submit(() => arrive('walkin', place), 'Your counter is shown below.')} />}
      <h3 id="today-bookings" className="scroll-mt-24 font-semibold">Today’s OPD bookings · India time</h3>
      {data.bookings.map(b => <button key={b.id} className="button button-primary mr-2" disabled={busy}
        onClick={() => submit(() => arrive('opd', place, '', b.id), 'Checked in. No registration queue required.')}>
        Check in · {b.doctor || 'OPD'} · {b.time.slice(0,5)}
      </button>)}
      {!data.bookings.length && !offline && <p className="text-sm">No additional bookings available to check in today.</p>}
      {!camera && <button className="button button-outline" disabled={busy || !!alerts.length} onClick={() => submit(() => arrive('walkin', place), 'See your assigned counter below.')}>Walk-in · get a counter</button>}
    </> : <>
      <button className="button button-outline" aria-pressed={audible} onClick={async ()=>{
        if (audible) { setAudible(false); return }
        try {
          sound.current ??= new AudioContext()
          await sound.current.resume()
          chime()
          setAudible(true)
        } catch { setError('Audio unavailable. Monitor the alerts list.') }
      }}><Volume2 size={16}/>{audible ? 'Mute urgent alerts' : 'Enable urgent sound'}</button>
      <p role="status" className="font-semibold text-red-700">{alerts.length} open urgent requests · updates every 6 seconds</p>
      <div className="flex flex-wrap gap-3">{['A','B','C'].map(c => <span className="rounded-lg bg-blue-50 px-3 py-2 text-blue-950" key={c}>
        Counter {c} · {data.tickets.filter(t => t.counter === c).length} active
      </span>)}</div>
    </>}
    {busy && <p role="status">Sending…</p>}
    {!camera && status && <p role="status">{status}</p>}
    {(offline || (!camera && error)) && <p role="alert" className="text-red-700">{error} {offline}</p>}
    {!patient && !data.tickets.length && !offline && <p>No open tickets.</p>}
    {data.tickets.map(t => <article key={t.id} className={'space-y-2 rounded-xl border p-4 ' + (urgent(t) ? 'border-red-300 bg-red-50 text-red-950' : 'border-slate-200')}>
      <strong>#{t.id} · {labels[t.kind]} {t.counter && '· Counter ' + t.counter}</strong>
      <p className="text-sm">{new Date(t.created_at).toLocaleString()} · {t.patient} {t.location}</p>
      {t.note && <p className="break-words">{t.note}</p>}
      <p>{t.acknowledged ? 'Acknowledged by staff' : 'Waiting for staff acknowledgement'}</p>
      {t.room && <strong>Staff direction · {t.room}</strong>}
      {patient && t.room && <button className="button button-outline ml-2" onClick={() => {
        if ('speechSynthesis' in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance('Staff directions: ' + t.room))
      }}><Volume2 size={16}/> Read aloud</button>}
      {!patient && !t.acknowledged && <button disabled={busy} className="button button-primary" onClick={() => submit(() => handleTicket(t.id,'claim'), 'Acknowledged.')}>Acknowledge</button>}
      {!patient && !t.acknowledged && t.kind === 'walkin' &&
        <button className="button button-outline ml-2" disabled={busy} onClick={() => submit(() => handleTicket(t.id,'rebalance'), 'Counter updated.')}>Move to quieter counter</button>}
      {t.mine && t.kind === 'opd' && <p>Manage this visit in Appointments.</p>}
      {t.mine && <div className="flex flex-wrap gap-2">
        <input aria-label="Confirmed room" className={field} maxLength={60} placeholder="Confirmed room / directions" value={rooms[t.id] || ''} onChange={e => setRooms({...rooms,[t.id]:e.target.value})} />
        <button disabled={busy || !rooms[t.id]?.trim()} className="button button-primary" onClick={() => submit(() => handleTicket(t.id,'direct',rooms[t.id]), 'Directions sent.')}>Send directions</button>
        {t.kind !== 'opd' && <button disabled={busy} className="button button-outline" onClick={() => {
          if (window.confirm('Has staff attended this person? Closing removes their ticket and directions.')) void submit(() => handleTicket(t.id,'close'), 'Closed.')
        }}>Mark attended</button>}
      </div>}
    </article>)}
  </section>
}
