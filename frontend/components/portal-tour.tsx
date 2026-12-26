"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { ArrowRight, Bell, CalendarDays, Compass, MapPin, MessagesSquare, Users, Video, ChartColumn, X, ClipboardCheck } from "lucide-react"
import type { UserRole } from "@/lib/auth/server"
import styles from "./portal-tour.module.css"

const stops = {
  "Appointments": [CalendarDays, "Plan your visit", "See your bookings or choose a doctor and an available time. Already booked for today? Go straight to Patient Check-In."],
  "Patient Check-In": [ClipboardCheck, "Check in on arrival", "Select today's booking once. If you came without a booking, choose Walk-in to get a counter. Watch your ticket for directions."],
  "AI Receptionist": [MessagesSquare, "Ask for help", "Type or speak your message. AI review is optional. For urgent help, tell nearby staff immediately. Sending a help request is a separate step."],
  "Navigation": [MapPin, "Find your way", "Try “Dawai kahan milegi?” to find the pharmacy. These are demo routes. Confirm the destination with reception."],
  "Alerts": [Bell, "Review urgent requests", "Check open requests and the patient's location. Coordinate with nearby staff before sending directions."],
  "Queue Management": [Users, "Manage arrivals", "Claim an open ticket, send a verified room and close the ticket after service. The patient sees updates on their screen."],
  "Vision Monitor": [Video, "Monitor reception", "Start the reception camera only with permission. Verify possible fall signals in person. The tour does not start the camera."],
  "Analytics": [ChartColumn, "Review today's activity", "Compare arrivals and served tickets, then check open walk-ins by counter. Daily totals follow India time."],
} as const
type Stop = keyof typeof stops
const staff: Stop[] = ["Alerts", "Queue Management", "Appointments", "Vision Monitor"]
const tours: Record<UserRole, Stop[]> = {
  patient: ["Appointments", "Patient Check-In", "AI Receptionist", "Navigation"],
  doctor: ["Appointments", "Alerts", "Queue Management", "Navigation"],
  receptionist: staff,
  admin: [...staff, "Analytics"],
}

export default function PortalTour({role, userId, navigate, onOpenChange}: {
  role: UserRole; userId: string; onOpenChange: (open: boolean) => void; navigate: (target: Stop) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [step, setStep] = useState(0)
  const key = "medifront:tour:v1:" + userId + ":" + role
  const route = tours[role]
  const target = route[step]
  const [Icon, title, body] = stops[target]
  const appointments = role !== "patient" && target === "Appointments"
  const last = step === route.length - 1

  const [active, setActive] = useState(false)
  const [playing, setPlaying] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (new URLSearchParams(location.search).has("view")) return
    try {
      if (localStorage.getItem(key)) return
      setActive(true)
    } catch { /* Manual replay is available without storage. */ }
  }, [key])

  useLayoutEffect(() => {
    if (!active) return
    const modal = dialog.current!
    const root = document.documentElement
    const previous = root.style.overflow
    const scroll = window.scrollY
    root.style.overflow = "hidden"
    onOpenChange(true)
    modal.showModal()
    setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches)
    try { localStorage.setItem(key, "seen") } catch {}
    return () => {
      modal.close()
      root.style.overflow = previous
      window.scrollTo({top: scroll, behavior: "instant"})
      onOpenChange(false)
    }
  }, [active, key, onOpenChange])

  useLayoutEffect(() => {
    if (!active) return
    const panel = card.current!
    const focus = ring.current!
    const modal = dialog.current!
    function position() {
      const item = document.querySelector<HTMLElement>('[data-tour="' + target + '"]')
      if (!item) return
      const sidebar = item.closest("aside")!
      const stacked = modal.clientWidth <= 660
      const before = item.getBoundingClientRect()
      if (stacked || before.top < 50 || before.bottom > modal.clientHeight - 50) {
        sidebar.scrollTop += before.top - (stacked ? 24 : modal.clientHeight / 2)
      }
      const rect = item.getBoundingClientRect()
      Object.assign(focus.style, {
        top: rect.top + "px", left: rect.left + "px",
        width: rect.width + "px", height: rect.height + "px",
      })
      const center = rect.top + rect.height / 2
      const top = stacked ? rect.bottom + 22 :
        Math.max(10, Math.min(center - panel.offsetHeight / 2, modal.clientHeight - panel.offsetHeight - 10))
      panel.style.top = top + "px"
      panel.style.left = (stacked ? (modal.clientWidth - panel.offsetWidth) / 2 : rect.right + 24) + "px"
      panel.style.setProperty("--pointer", (stacked ? 55 : center - top) + "px")
      panel.style.maxHeight = (modal.clientHeight - top - 10) + "px"
      panel.scrollTop = 0
    }
    const observer = new ResizeObserver(position)
    observer.observe(modal)
    observer.observe(panel)
    const frame = requestAnimationFrame(position)
    window.addEventListener("resize", position)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      window.removeEventListener("resize", position)
    }
  }, [active, target])

  useEffect(() => {
    if (!active || !playing || last) return
    const timer = setTimeout(() => setStep(n => n + 1), 9000)
    return () => clearTimeout(timer)
  }, [active, playing, last, step])

  function close() {
    setActive(false)
    setStep(0)
  }

  return <>
    <button className={styles.trigger} title="Take a tour" aria-label="Take a tour" onClick={() => setActive(true)}>
      <Compass size={17}/> <span>Take a tour</span>
    </button>
    <dialog data-portal-tour className={styles.dialog} ref={dialog} aria-labelledby="tour-title" onCancel={close}
      onKeyDown={e => {
        if (e.key === "ArrowLeft") setStep(Math.max(0, step - 1))
        if (e.key === "ArrowRight" && !last) setStep(step + 1)
      }}>
      <div ref={ring} className={styles.ring} aria-hidden="true" />
      <div ref={card} className={styles.card}>
        <div className={styles.head}>
          <Icon size={19}/><span>{target}</span>
          {!last && <button onClick={() => setPlaying(!playing)}>{playing ? "Pause" : "Play"}</button>}
          <button aria-label="Close tour" onClick={close}><X size={18}/></button>
        </div>
        <div className={styles.content}>
        <div aria-live="polite" aria-atomic="true">
          <small>Step {step+1} of {route.length} · {role} tour</small>
          <h2 id="tour-title">{appointments ? "Review appointments" : title}</h2>
          <p>{appointments ? role === "doctor" ? "Accept bookings, call checked-in patients and save consultation notes." : "Review bookings and update appointment status as patients arrive and complete their visits." : body}</p>
          <button className={styles.link} onClick={() => { close(); navigate(target) }}>
            <Icon size={16}/> Open {target} <ArrowRight size={15}/>
          </button>
        </div>
        <div className={styles.controls}>
          <button onClick={close}>Skip tour</button>
          <button disabled={!step} onClick={() => setStep(step-1)}>Back</button>
          <button className={styles.next} onClick={() => last ? close() : setStep(step+1)}>
            {last ? "Finish" : "Next"} <ArrowRight size={16}/>
          </button>
        </div>
      </div>
      </div>
    </dialog>
  </>
}
