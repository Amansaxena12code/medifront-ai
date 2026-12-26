"use client"

import { useEffect, useState } from "react"
import { request } from "@/lib/api/fastapi"

function useFeed<T>(path: string, interval = 0) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState("")
  useEffect(() => {
    let stopped = false
    let timer: ReturnType<typeof setTimeout>
    async function load() {
      try {
        const next = await request<T>(path)
        if (!stopped) { setData(next); setError("") }
      } catch {
        if (!stopped) { setError("Updates unavailable. Check the API connection."); setData(undefined) }
      }
      if (interval && !stopped) timer = setTimeout(load, interval)
    }
    void load()
    return () => { stopped = true; clearTimeout(timer) }
  }, [path, interval])
  return {data, error}
}

type Metrics = Record<string, number | string | null>
function Tiles({values}: {values: Metrics}) {
  return <dl className="grid gap-3 sm:grid-cols-3">
    {Object.entries(values).map(([key, value]) => <div key={key} className="rounded-xl border p-4">
      <dt className="text-sm capitalize">{key.replaceAll("_", " ")}</dt>
      <dd className="text-2xl font-bold">{value ?? "—"}</dd>
    </div>)}
  </dl>
}

export function Analytics() {
  const {data, error} = useFeed<{today: Metrics; appointments: Metrics; counters: Metrics}>("/operations/analytics", 15000)
  return <section className="panel space-y-4 p-6">
    <h2 className="text-xl font-bold">Reception today · India time</h2>
    {data ? <>
      <Tiles values={data.today} />
      <p>Minutes to close averages completed tickets created today. Requests include urgent help and reviews.</p>
      <h3>Appointments today</h3>
      {Object.keys(data.appointments).length ? <Tiles values={data.appointments}/> : <p>No bookings today.</p>}
      <h3>Open walk-ins · last 12 hours</h3>
      <Tiles values={{A:0,B:0,C:0,...data.counters}}/>
    </> : error || "Loading…"}
  </section>
}

export function Zones() {
  const {data, error} = useFeed<{counts: Metrics; routing:boolean; review:boolean}>("/operations/zones", 2000)
  return <section className="panel space-y-3 p-5">
    <h2>Live camera zones · left to right</h2>
    {data?.review && <strong role="alert" className="text-red-700">Possible fall pattern. Check the scene in person now.</strong>}
    {data && Object.keys(data.counts).length ? <Tiles values={data.counts}/> : error || "Waiting for five recent live frames."}
    <p>{data?.routing ? "Camera counts and tickets guide walk-ins." : "Ticket routing only."} Experimental posture check may miss events or give false alerts. No automatic dispatch.</p>
  </section>
}

type Guide = Record<string,string>
type Reply = {sources:Guide; answer:string; generated:boolean}
export function Directory() {
  const {data, error} = useFeed<{guide:Guide; configured:boolean}>("/directory")
  const [question, setQuestion] = useState("")
  const [generate, setGenerate] = useState(false)
  const [reply, setReply] = useState<Reply>()
  const [status, setStatus] = useState("")
  const [busy, setBusy] = useState(false)
  async function ask() {
    setBusy(true)
    setStatus("")
    setReply(undefined)
    try {
      const result = await request<Reply>("/directory", {method:"POST", body:JSON.stringify({question, generate})})
      setReply(result)
      if (!Object.keys(result.sources).length) setStatus("No matching guide. Ask reception.")
      else if (generate && !result.generated) setStatus("Showing directory sources only.")
    } catch { setStatus("Search unavailable. Browse the directory below.") }
    finally { setBusy(false) }
  }
  return <section className="panel space-y-4 p-6">
    <h2 className="text-xl font-bold">Hospital guide · demo layout</h2>
    <p>Example routes from the main entrance. Verify with staff. For urgent help contact nearby staff immediately.</p>
    <form className="flex flex-wrap gap-3" onSubmit={e => {e.preventDefault(); if (!busy) void ask()}}>
      <input className="min-w-0 flex-1 rounded-lg border p-3" aria-label="Directory question" placeholder="Dawai kahan milegi?" required maxLength={240} value={question} onChange={e=>setQuestion(e.target.value)}/>
      <button className="button button-primary" disabled={busy || !question.trim()}>{busy ? "Searching…" : "Ask guide"}</button>
    </form>
    <p>Use English or Hinglish. Leave out personal and medical details.</p>
    {data?.configured && <label><input type="checkbox" checked={generate} onChange={e=>setGenerate(e.target.checked)}/> Send this question to Google Gemini for an AI summary</label>}
    <div aria-live="polite">{status || error}
      {reply?.generated && <p>AI summary · verify with staff — {reply.answer}</p>}
      {Object.entries(reply?.sources || {}).map(([key,text])=><p className="my-2 rounded-lg border p-3" key={key}><b>Source · {key}</b> {text}</p>)}
    </div>
    {Object.entries(data?.guide || {}).map(([key,text])=><details key={key} className="border-t pt-3">
      <summary className="cursor-pointer font-semibold uppercase">{key}</summary><p className="py-2">{text}</p>
    </details>)}
  </section>
}

export function DoctorList() {
  const {data,error} = useFeed<{id:string; full_name:string|null}[]>("/doctors")
  return <section className="panel space-y-3 p-6">
    <h2>Doctors</h2>
    {data ? data.length ? data.map(d => <p key={d.id}>{d.full_name || "Doctor"}</p>) : "No doctors available." : error || "Loading..."}
  </section>
}
