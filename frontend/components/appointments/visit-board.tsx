'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { request, cancelAppointment } from '@/lib/api/fastapi'
import type { AppointmentStatus } from '@/lib/appointments/types'

type Visit = {
  id:string; person_id:string; full_name:string|null; age_years:number|null; gender:string|null
  status:AppointmentStatus; appointment_date:string; appointment_time:string; today:boolean
  reason:string|null; checked_in:string|null; called_at:string|null; started_at:string|null
  finished_at:string|null; room:string|null; rejection_reason:string|null
  doctor_notes?:string; prescription?:string; ai_priority?:string
}
type Action = 'accept'|'reject'|'call'|'release'|'start'|'save'|'complete'|'cancel'|'review'
const primary = 'button button-primary'
const secondary = 'button button-outline'
const input = 'block w-full rounded-lg border border-slate-300 p-3 bg-white text-slate-900'
const name = (v:Visit) => v.full_name?.trim() || 'Name not provided'
const date = (v:Visit) => v.appointment_date + ' · ' + v.appointment_time.slice(0,5)

export default function VisitBoard({doctor, revision=0}: {doctor:boolean; revision?:number}) {
  const [rows,setRows] = useState<Visit[]>()
  const [room,setRoom] = useState('')
  const [error,setError] = useState('')
  const [message,setMessage] = useState('')
  const [busy,setBusy] = useState(false)
  const generation = useRef(0)
  const refresh = useCallback(async () => {
    const id = ++generation.current
    try {
      const list = await request<Visit[]>('/visits')
      if (generation.current === id) { setRows(list); setError('') }
    } catch {
      if (generation.current === id) setError('Visit updates unavailable. Refresh before taking action.')
    }
  }, [])
  useEffect(() => {
    void refresh()
    const timer = setInterval(refresh, 12000)
    window.addEventListener('reception-update',refresh)
    return () => {clearInterval(timer); window.removeEventListener('reception-update',refresh)}
  }, [refresh,revision])

  async function act(v:Visit,action:Action, fields:Record<string,string>={}) {
    if (busy) return
    if (action==='review' && !confirm('Send only this booking reason to Google Gemini and share the resulting priority with your assigned doctor? This will not send an urgent alert.')) return
    if (action==='reject') {
      const reason = prompt('Reason for declining this booking (shared with patient, max 250 characters)')
      if (!reason?.trim()) return
      fields.reason = reason.trim()
    }
    if (action==='release' && !confirm('Withdraw room directions and return this patient to the queue?')) return
    if (action==='cancel' && !confirm('Cancel this appointment?')) return
    if (action==='complete' && !confirm('Finalize this visit? The patient will see the prescription. Private notes stay with you.')) return
    setBusy(true)
    setMessage('')
    try {
      if (action==='release' && !confirm('Withdraw room directions and return this patient to the queue?')) return
    if (action==='cancel') await cancelAppointment(v.id)
      else if (action==='review') await request('/visits/'+v.id+'/review',{method:'POST'})
      else await request('/visits/'+v.id,{method:'PATCH',body:JSON.stringify({action,...fields})})
      setMessage(({save:'Draft saved.', complete:'Consultation completed.', release:'Room call withdrawn.', call:'Room sent to the patient.',start:'Consultation started.',review:'AI suggestion saved.',accept:'Appointment confirmed.',reject:'Appointment declined.',cancel:'Appointment cancelled.'})[action])
      window.dispatchEvent(new Event('reception-update'))
      await refresh()
    } catch(e) {
      setMessage(e instanceof Error ? e.message : 'Action failed. Refresh and try again.')
    } finally {setBusy(false)}
  }

  const active = rows?.find(v=>v.status==='confirmed' && v.called_at)
  const next = rows?.find(v=>v.today && v.checked_in && v.status==='confirmed' && !v.called_at)
  return <section className="space-y-4 p-4 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2>{doctor?'Assigned appointments':'My appointments'}</h2>
      <button className={secondary} onClick={refresh}>Refresh visits</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-blue-50 p-3 text-blue-950">{message}</p>}
    {doctor && !active && <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-teal-950">
      <strong>Next checked-in patient · {next ? name(next) + ' · ' + date(next) : 'None ready'}</strong>
      <p className="my-2">Confirmed visits in appointment order. Check urgent requests separately.</p>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Consultation room" className="rounded-lg border bg-white p-2" value={room} maxLength={60} placeholder="Room / directions" onChange={e=>setRoom(e.target.value)}/>
        <button disabled={!next || !room.trim() || busy || !!error} className={primary} onClick={()=>next && act(next,'call',{room})}>Call next patient</button>
      </div>
    </div>}
    {!rows && !error && <p>Loading visits…</p>}
    {rows?.length===0 && <p>No appointments yet.</p>}
    {rows?.map(v=>{
      const pending = v.status==='confirmed' || v.status==='scheduled'
      const past = rows.filter(x=>x.person_id===v.person_id && x.id!==v.id && x.status==='completed' && date(x)<date(v))
      return <article key={v.id} className="space-y-3 rounded-xl border p-4">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <div><strong className="text-base">{doctor ? name(v) : 'Doctor · '+name(v)}</strong>
            <p>{date(v)} · IST</p></div>
          <span className="rounded-full bg-blue-50 px-3 py-1 font-semibold text-blue-900">
            {v.rejection_reason?'Declined':!pending?v.status:v.started_at?'In consultation':v.called_at?'Called':v.status}
          </span>
        </header>
        <p>Age: {v.age_years ?? 'Not provided'} · Gender: {v.gender || 'Not provided'}</p>
        <p className="break-words">Reason / symptoms: {v.reason || 'Not provided'}</p>
        {v.rejection_reason && <p>Decline reason: {v.rejection_reason}</p>}
        {v.ai_priority && <p className={v.ai_priority==='emergency'?'font-bold text-red-600':''}>AI suggestion · {v.ai_priority.toUpperCase()} · Requires staff review</p>}
        {!doctor && pending && v.ai_priority==='emergency' && <p role="alert">Tell nearby staff immediately. AI review does not send an alert.</p>}
        {pending && v.checked_in && <p className="font-semibold">Checked in {v.room && ' · '+v.room}</p>}
        <fieldset disabled={busy || !!error} className="flex min-w-0 flex-wrap gap-2">
          {doctor && v.status==='scheduled' && <>
            <button className={primary} onClick={()=>act(v,'accept')}>Accept</button>
            <button className={secondary} onClick={()=>act(v,'reject')}>Reject</button>
          </>}
          {!doctor && pending && !v.called_at && <>
            {v.reason && !v.ai_priority && <button className={secondary} onClick={()=>act(v,'review')}>Review reason with Gemini</button>}
            <button className={secondary} onClick={()=>act(v,'cancel')}>Cancel booking</button>
          </>}
          {doctor && v===active && !v.started_at && <button className={secondary} onClick={()=>act(v,'release')}>Withdraw room call</button>}
          {doctor && v===active && !v.started_at && <button className={primary} onClick={()=>act(v,'start')}>Start consultation</button>}
        </fieldset>
        {doctor && v===active && v.started_at && <form className="space-y-3" onSubmit={e=>{
          e.preventDefault()
          const data = new FormData(e.currentTarget)
          const complete = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='complete'
          void act(v,complete?'complete':'save',{notes:String(data.get('notes')),prescription:String(data.get('prescription'))})
        }}>
          <label className="block">Private medical notes<textarea className={input} name="notes" maxLength={5000} defaultValue={v.doctor_notes || ''}/></label>
          <label className="block">Prescription / instructions · shared when completed<textarea className={input} name="prescription" maxLength={3000} defaultValue={v.prescription || ''}/></label>
          <p>Demo only. Save a draft before leaving this page.</p>
          <button disabled={busy || !!error} className={secondary} type="submit">Save draft</button>
          <button disabled={busy || !!error} className={primary} type="submit" value="complete">Complete consultation</button>
        </form>}
        {v.finished_at && <div className="whitespace-pre-wrap break-words rounded-lg border p-3">
          {doctor && <p>Private notes: {v.doctor_notes || 'None'}</p>}
          <p>Doctor's prescription / instructions · Demo record</p>
          <p>{v.prescription || 'None recorded'}</p>
        </div>}
        {doctor && <details><summary className="cursor-pointer">Patient history with you ({past.length})</summary>
          {past.map(x=><div className="my-2 whitespace-pre-wrap break-words border-l-2 pl-3" key={x.id}>
            <strong>{date(x)}</strong><p>{x.reason}</p><p>{x.doctor_notes}</p><p>{x.prescription}</p>
          </div>)}
        </details>}
      </article>
    })}
  </section>
}
