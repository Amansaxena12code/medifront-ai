"use client"

import { useEffect, useRef, useState } from "react"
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

export default function PortalTour({role, userId, navigate}: {
  role: UserRole; userId: string; navigate: (target: Stop) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [step, setStep] = useState(0)
  const key = "medifront:tour:v1:" + userId + ":" + role
  const route = tours[role]
  const target = route[step]
  const [Icon, title, body] = stops[target]
  const appointments = role !== "patient" && target === "Appointments"
  const last = step === route.length - 1

  useEffect(() => {
    if (new URLSearchParams(location.search).has("view")) return
    try {
      if (localStorage.getItem(key)) return
      dialog.current?.showModal()
      localStorage.setItem(key, "seen")
    } catch { /* Manual replay still works without local storage. */ }
  }, [key])

  function close() {
    dialog.current?.close()
    setStep(0)
  }

  return <>
    <button className={styles.trigger} title="Take a tour" aria-label="Take a tour" onClick={() => dialog.current?.showModal()}>
      <Compass size={17}/> <span>Take a tour</span>
    </button>
    <dialog className={styles.dialog} ref={dialog} aria-labelledby="tour-title" onCancel={close}
      onKeyDown={e => {
        if (e.key === "ArrowLeft") setStep(Math.max(0, step - 1))
        if (e.key === "ArrowRight" && !last) setStep(step + 1)
      }}>
      <div className={styles.banner}>
        <div className={styles.head}><span>{role} portal · Quick tour</span>
          <button aria-label="Close tour" onClick={close}><X size={19}/></button>
        </div>
        <div className={styles.path} aria-hidden="true">
          {route.map((name, index) => {
            const Symbol = stops[name][0]
            return <span key={name} data-current={index === step}><Symbol size={21}/></span>
          })}
        </div>
      </div>
      <div className={styles.content}>
        <div aria-live="polite" aria-atomic="true">
          <small>Step {step+1} of {route.length} · {target}</small>
          <h2 id="tour-title">{appointments ? "Review appointments" : title}</h2>
          <p>{appointments ? role === "doctor" ? "Review your assigned appointments and planned consultation times." : "Review bookings and update appointment status as patients arrive and complete their visits." : body}</p>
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
    </dialog>
  </>
}
