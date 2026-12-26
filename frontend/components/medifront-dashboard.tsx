"use client"

import { useEffect, useMemo, useState } from "react"
import AppointmentManagement from "@/components/appointments/appointment-management"
import type { Profile, UserRole } from "@/lib/auth/server"
import { LogoutButton } from "@/components/auth/logout-button"
import { getStats, type StatsResponse } from "@/lib/api/fastapi"
import AiTriagePanel from "@/components/triage/ai-triage-panel"
import { Directory, Analytics, Zones, DoctorList } from "./hospital-tools"
import PortalTour from "./portal-tour"
import Reception from "@/components/reception-board"
import VisionMonitorPanel from "@/components/vision/vision-monitor-panel"
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  FileText,
  HeartPulse,
  Hospital,
  Languages,
  LayoutDashboard,
  Map,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Navigation,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  Moon,
  Sun,
  Users,
  Video,
  X,
  Zap,
} from "lucide-react"

type ViewKey = "Dashboard" | "Patient Check-In" | "AI Receptionist" | "Appointments" | "Queue Management" | "Navigation" | "Vision Monitor" | "Alerts" | "Patients" | "Doctors" | "Analytics" | "Settings" | "Kiosk"

type IconType = typeof LayoutDashboard

const roleDetails = {
  patient: { title: "Patient", description: "Check in, book an appointment or request help.", color: "#086653", background: "#ddf7ef" },
  doctor: { title: "Doctor", description: "Review urgent requests, send directions and manage appointments.", color: "#184fa0", background: "#e6efff" },
  receptionist: { title: "Receptionist", description: "Manage arrivals, balance counters and guide patients.", color: "#884500", background: "#fff0d9" },
  admin: { title: "Admin", description: "Monitor reception activity, queues and staff alerts.", color: "#64359c", background: "#f0e7ff" },
}

function visibleTo(role: UserRole | undefined, view: ViewKey) {
  if (role === "patient" || !role) {
    return !["Vision Monitor", "Patients", "Analytics", "Queue Management"].includes(view)
  }
  if (view === "Analytics") return role === "admin"
  return true
}

const navGroups: { label: string; items: { label: ViewKey; icon: IconType }[] }[] = [
  { label: "Operations", items: [
    { label: "Dashboard", icon: LayoutDashboard },
    { label: "Patient Check-In", icon: ShieldCheck },
    { label: "AI Receptionist", icon: MessageCircle },
    { label: "Appointments", icon: CalendarDays },
    { label: "Queue Management", icon: Clock3 },
  ] },
  { label: "Hospital tools", items: [
    { label: "Navigation", icon: Map },
    { label: "Vision Monitor", icon: Video },
    { label: "Alerts", icon: AlertTriangle },
    { label: "Patients", icon: Users },
    { label: "Doctors", icon: Stethoscope },
    { label: "Analytics", icon: BarChart3 },
  ] },
]

function PageHeader({ title, eyebrow = "MediCare City Hospital", action }: { title: string; eyebrow?: string; action?: React.ReactNode }) {
  return <div className="page-header"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1></div>{action}</div>
}

function DashboardView({ onNavigate, role }: { onNavigate: (view: ViewKey) => void; role?: UserRole }) {
  const [stats, setStats] = useState<StatsResponse | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState<string | null>(null)

  const fetchStats = () => {
    setStatsLoading(true)
    setStatsError(null)
    getStats()
      .then((data) => {
        setStats(data)
        setStatsLoading(false)
      })
      .catch((err) => {
        console.error("Failed to load dashboard statistics:", err)
        setStatsError(err instanceof Error ? err.message : "Failed to load live database stats")
        setStatsLoading(false)
      })
  }

  useEffect(() => {
    fetchStats()
  }, [])

  const kpis = [
    {
      label: "Patients in system",
      value: statsLoading ? "..." : stats ? stats.patients.toLocaleString() : "—",
      change: stats ? "Live DB" : statsError ? "Offline" : "Syncing",
      note: "Registered in Neon DB",
      icon: Users,
      tone: "blue",
    },
    {
      label: "Active Doctors",
      value: statsLoading ? "..." : stats ? stats.doctors.toLocaleString() : "—",
      change: stats ? "Live DB" : statsError ? "Offline" : "Syncing",
      note: "Hospital clinical staff",
      icon: Stethoscope,
      tone: "teal",
    },
    {
      label: "Total Appointments",
      value: statsLoading ? "..." : stats ? stats.appointments.toLocaleString() : "—",
      change: stats ? "Live DB" : statsError ? "Offline" : "Syncing",
      note: "Scheduled in database",
      icon: CalendarDays,
      tone: "purple",
    },
  ]

  return <>
    <PageHeader title={role ? roleDetails[role].title + " Dashboard" : "Dashboard"} action={
      <button className="button button-primary" onClick={() => onNavigate(role === "patient" ? "Patient Check-In" : "Alerts")}>
        <ShieldCheck size={16} /> {role === "patient" ? "Start check-in" : "Review alerts"}
      </button>
    } />
    <p className="page-subtitle">{role && roleDetails[role].description}</p>
    {role !== "patient" && <>
    {statsError && (
      <div style={{ marginBottom: "16px", padding: "10px 14px", borderRadius: "8px", background: "#fff5f5", border: "1px solid #ffd4d4", color: "#c83b46", fontSize: "11px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span>⚠️ <strong>Live Database Stats Notice:</strong> {statsError}</span>
        <button className="button button-outline" style={{ padding: "3px 8px", fontSize: "10px" }} onClick={fetchStats}>Retry</button>
      </div>
    )}
    <div className="kpi-grid">{kpis.map((kpi) => { const Icon = kpi.icon; return <div className="kpi-card" key={kpi.label}><div className={`kpi-icon ${kpi.tone}`}><Icon size={18} /></div><div className="kpi-label">{kpi.label}</div><div className="kpi-value">{kpi.value}</div><div className="kpi-meta"><span className={`kpi-change ${kpi.tone}`}>{kpi.change}</span><span>{kpi.note}</span></div></div> })}</div>
    <div>
      <AiTriagePanel patient={false} onNavigate={onNavigate} />
    </div>
    </>}
    <AppointmentManagement role={role} />
  </>
}

function KioskView({ onNavigate, role }: { role?: UserRole; onNavigate: (view: ViewKey) => void }) {
  const actions: readonly [string, IconType, ViewKey][] = [
    ["Check In", ShieldCheck, "Patient Check-In"],
    ["Book Appointment", CalendarDays, "Appointments"],
    ["Find My Doctor", Stethoscope, "Doctors"],
    ["Hospital Navigation", Navigation, "Navigation"],
    ["Talk to AI Assistant", MessageCircle, "AI Receptionist"],

  ]
  return <div className="kiosk-shell"><div className="kiosk-top"><div className="brand-mark large"><Hospital size={22} /></div><div><strong>MEDIFRONT <span>AI</span></strong><small>{role ? roleDetails[role].title : "Guest"} · Kiosk</small></div><div className="kiosk-tools"><button className="button button-outline" onClick={() => onNavigate("Settings")}><Languages size={16} /> English <ChevronDown size={14} /></button><button className="icon-button" aria-label="Close kiosk" onClick={() => onNavigate("Dashboard")}><X size={18} /></button></div></div><div className="kiosk-content"><div className="kiosk-welcome"><p className="eyebrow">MediCare City Hospital</p><h1>Welcome to MediFront AI</h1><p>How can we help you today?</p></div>{role === "patient" && <Reception role={role} camera />}<div className="kiosk-actions">{actions.map(([label, Icon, target]) => <button key={label} className="kiosk-action" onClick={() => onNavigate(target)}><Icon size={30} /><span>{label}</span><ArrowRight size={18} /></button>)}</div><div className="kiosk-footer"><span><AccessibilityIcon /> Accessibility options</span><span><ShieldCheck size={15} /> Your information is private and secure</span></div></div></div>
}

function AccessibilityIcon() { return <span className="accessibility-icon">A</span> }

export default function MediFrontDashboard({
  role,
  profile,
  userEmail,
}: {
  role?: UserRole
  profile?: Profile
  userEmail?: string
}) {
  const [activeView, setActiveView] = useState<ViewKey>("Dashboard")
  const [mobileNav, setMobileNav] = useState(false)
  const [search, setSearch] = useState("")
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [theme, setTheme] = useState<"light" | "dark">("light")

  const displayName = profile?.full_name || (userEmail ? userEmail.split("@")[0] : "MediFront User")
  const details = role ? roleDetails[role] : null
  const roleTitle = details?.title ?? "Account"
  const initials = profile?.full_name
    ? profile.full_name
        .split(" ")
        .filter(Boolean)
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : displayName.slice(0, 2).toUpperCase()

  useEffect(() => {
    const view = new URLSearchParams(window.location.search).get("view")
    const links: Record<string, ViewKey> = {
      navigation: "Navigation", analytics: "Analytics", kiosk: "Kiosk", checkin: "Patient Check-In", appointments: "Appointments",
      queue: "Queue Management", alerts: "Alerts", triage: "AI Receptionist", vision: "Vision Monitor",
    }
    if (view && Object.hasOwn(links, view) && visibleTo(role, links[view])) {
      setActiveView(links[view])
    }
    const savedTheme = window.localStorage.getItem("medifront-theme")
    if (savedTheme === "dark" || savedTheme === "light") setTheme(savedTheme)
  }, [])
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    window.localStorage.setItem("medifront-theme", theme)
  }, [theme])
  const nav = (view: ViewKey) => { if (visibleTo(role, view)) setActiveView(view); setMobileNav(false) }
  const isKiosk = activeView === "Kiosk"
  const [tourOpen, setTourOpen] = useState(false)
  const filteredNav = useMemo(() => navGroups.map((group) => ({ ...group, items: group.items.filter((item) => visibleTo(role, item.label) && (tourOpen || item.label.toLowerCase().includes(search.toLowerCase()))) })).filter((group) => group.items.length), [search, role, tourOpen])
  if (isKiosk) return <KioskView onNavigate={nav} role={role} />
  return <div className="app-shell"><aside className={`sidebar ${mobileNav ? "open" : ""}`}><div className="brand"><div className="brand-mark"><Hospital size={19} /></div><div><strong>MEDIFRONT <span>AI</span></strong><small>{roleTitle} portal</small></div><button className="mobile-close icon-button" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={18} /></button></div><div className="sidebar-search"><Search size={15} /><input placeholder="Search menu" value={search} onChange={(e) => setSearch(e.target.value)} /></div><nav>{filteredNav.map((group) => <div className="nav-group" key={group.label}><p>{group.label}</p>{group.items.map(({ label, icon: Icon }) => <button key={label} data-tour={label} className={`nav-item ${activeView === label ? "active" : ""}`} onClick={() => nav(label)}><Icon size={17} /><span>{label}</span></button>)}</div>)}<div className="nav-group"><p>System</p><button className={`nav-item ${activeView === "Settings" ? "active" : ""}`} onClick={() => nav("Settings")}><Settings size={17} /><span>Settings</span></button><button className="nav-item" onClick={() => nav("Kiosk")}><LayoutDashboard size={17} /><span>Open kiosk mode</span></button></div></nav><div className="sidebar-bottom"><div className="system-status"><span className="live-dot" /><div><strong>MediFront AI</strong><span>Demo environment</span></div></div><div className="profile"><div className="avatar">{initials}</div><div><strong>{displayName}</strong><span>{roleTitle}</span></div></div></div></aside><div className={`sidebar-overlay ${mobileNav ? "show" : ""}`} onClick={() => setMobileNav(false)} /><main className="main"><header className="topbar"><div className="topbar-left"><button className="menu-button icon-button" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={20} /></button><div className="crumb"><a href="/account" aria-label={"My account, " + roleTitle} style={{background: details?.background, color: details?.color, borderRadius: 20, padding: "6px 12px", fontSize: 13, fontWeight: 700}}>{roleTitle}</a><ArrowRight size={13} /><span>{activeView}</span></div></div><div className="topbar-actions">
    {role && profile && <PortalTour key={role + profile.id} role={role} userId={profile.id} navigate={nav} onOpenChange={setTourOpen} />}
    <div className="global-search"><Search size={16} /><input placeholder="Filter menu..." value={search} onChange={(e) => setSearch(e.target.value)} /></div><button className="language-button" onClick={() => nav("Settings")}><Languages size={16} /> EN <ChevronDown size={13} /></button><button className="icon-button notification" aria-label="Notifications" onClick={() => nav("Alerts")}><Bell size={18} /></button><div className="profile-menu"><button className="top-profile" aria-expanded={profileMenuOpen} aria-haspopup="menu" onClick={() => setProfileMenuOpen((open) => !open)}><div className="avatar small">{initials}</div><div><strong>{displayName}</strong><span>{roleTitle}</span></div><ChevronDown size={15} /></button>{profileMenuOpen && <div className="profile-popover" role="menu"><div className="profile-menu-label">Signed in as {roleTitle}</div>{userEmail && <div style={{ padding: "0 9px 6px", fontSize: "10px", color: "#8b9aaa", wordBreak: "break-all" }}>{userEmail}</div>}<button className="profile-menu-item" role="menuitem" onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? <Moon size={15} /> : <Sun size={15} />} {theme === "light" ? "Dark mode" : "Light mode"}</button><a href="/account" className="profile-menu-item" role="menuitem">My account &amp; role</a><div className="profile-menu-divider" /><LogoutButton /></div>}</div></div></header><div className="main-content">
  {activeView === "Dashboard" && <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
    <div><strong className="text-lg">{roleTitle} portal</strong><p className="text-sm">Signed in as {displayName}</p></div>
    <a href="/account" className="button button-outline">My account &amp; role</a>
  </div>}
  {role && (role !== "patient" || ["Dashboard", "Patient Check-In", "Queue Management", "Alerts", "AI Receptionist", "Appointments"].includes(activeView)) && (
    <Reception key={role} role={role} camera={activeView === "AI Receptionist"} />
  )}
  {activeView === "Alerts" && role && role !== "patient" && <Zones />}
  {["Patient Check-In", "Queue Management", "Alerts"].includes(activeView) ? (
    <button className="button button-outline" onClick={() => nav("Dashboard")}>Back to dashboard</button>
  ) : activeView === "Dashboard" ? (
    <DashboardView onNavigate={nav} role={role} />
  ) : activeView === "AI Receptionist" && role === "patient" ? (
    <button className="button button-outline" onClick={() => nav("Dashboard")}>Back to Dashboard</button>
  ) : activeView === "AI Receptionist" ? (
    <>
      <PageHeader
        title="AI Receptionist & Clinical Triage"
        eyebrow="Symptom guidance"
        action={
          <button className="button button-outline" onClick={() => nav("Dashboard")}>
            Back to Dashboard <ArrowRight size={15} />
          </button>
        }
      />
      <p className="page-subtitle">
        Conversational clinical triage and patient routing powered by Google Gemini. Enter patient symptoms for immediate priority classification.
      </p>
      <AiTriagePanel patient={false} onNavigate={nav} fullPage={true} />
    </>
  ) : activeView === "Vision Monitor" ? (
    <>
      <PageHeader
        title="Vision Monitor"
        eyebrow="YOLOv8n + OpenCV Reception Occupancy"
        action={
          <button className="button button-outline" onClick={() => nav("Dashboard")}>
            Back to Dashboard <ArrowRight size={15} />
          </button>
        }
      />
      <p className="page-subtitle">
        Real-time person detection and bounding box visualization using pretrained YOLOv8n and OpenCV webcam capture.
      </p>
      <VisionMonitorPanel />
      <Zones />
    </>
  ) : activeView === "Navigation" ? (
    <Directory />
  ) : activeView === "Analytics" && role === "admin" ? (
    <Analytics />
  ) : activeView === "Appointments" && role ? (
    <AppointmentManagement role={role} />
  ) : (
    activeView === "Doctors" ? <DoctorList /> :
    activeView === "Patients" && role ? <AppointmentManagement role={role} /> :
    <section className="panel space-y-4 p-6">
      <h2>Settings</h2>
      <a className="button button-outline" href="/account">My account &amp; role</a>
      <button className="button button-outline" onClick={() => setTheme(theme === "light" ? "dark" : "light")}>Use {theme === "light" ? "dark" : "light"} mode</button>
    </section>
  )}
</div><div className="mobile-bottom-nav">{[{ label: "Dashboard", icon: LayoutDashboard }, { label: "Appointments", icon: CalendarDays }, { label: "Alerts", icon: AlertTriangle }, { label: "Kiosk", icon: Hospital }].map(({ label, icon: Icon }) => <button key={label} className={activeView === label ? "active" : ""} onClick={() => nav(label as ViewKey)}><Icon size={18} /><span>{label}</span></button>)}</div></main></div>
}
