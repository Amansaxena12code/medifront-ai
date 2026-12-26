"use client"

import { useEffect, useMemo, useState } from "react"
import AppointmentManagement from "@/components/appointments/appointment-management"
import type { Profile, UserRole } from "@/lib/auth/server"
import { LogoutButton } from "@/components/auth/logout-button"
import { getStats, type StatsResponse } from "@/lib/api/fastapi"
import AiTriagePanel from "@/components/triage/ai-triage-panel"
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

const queues = [
  { department: "General Medicine", doctor: "Dr. Arjun Mehta", waiting: 21, token: "G-208", eta: "32 min", status: "Busy", progress: 72 },
  { department: "Cardiology", doctor: "Dr. Raj Sharma", waiting: 12, token: "C-104", eta: "24 min", status: "Normal", progress: 48 },
  { department: "Orthopedics", doctor: "Dr. Imran Khan", waiting: 9, token: "O-067", eta: "18 min", status: "Normal", progress: 38 },
  { department: "Pediatrics", doctor: "Dr. Neha Kapoor", waiting: 18, token: "P-146", eta: "27 min", status: "Busy", progress: 63 },
  { department: "Emergency", doctor: "Dr. Vikram Singh", waiting: 4, token: "E-031", eta: "6 min", status: "Priority", progress: 20 },
]

function StatusBadge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: string }) {
  return <span className={`status-badge status-${tone}`}>{children}</span>
}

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
    {
      label: "Waiting patients",
      value: "87",
      change: "Simulated",
      note: "in active queues",
      icon: Clock3,
      tone: "amber",
    },
    {
      label: "Average wait time",
      value: "18 min",
      change: "Simulated",
      note: "front desk estimate",
      icon: Activity,
      tone: "green",
    },
    {
      label: "Active alerts",
      value: "3",
      change: "1 urgent",
      note: "needs attention",
      icon: AlertTriangle,
      tone: "red",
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
    <div style={{ marginBottom: "16px", padding: "10px 14px", borderRadius: "8px", background: "#f0f7fb", border: "1px solid #d4e8f3", color: "#326284", fontSize: "11px", display: "flex", alignItems: "center", gap: "8px" }}><Zap size={14} /><span><strong>Hospital Environment Notice:</strong> Sensor queues and AI vision metrics below display simulated clinic activity. Database appointments and role authorization are fully connected to Neon PostgreSQL.</span></div>
    {statsError && (
      <div style={{ marginBottom: "16px", padding: "10px 14px", borderRadius: "8px", background: "#fff5f5", border: "1px solid #ffd4d4", color: "#c83b46", fontSize: "11px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span>⚠️ <strong>Live Database Stats Notice:</strong> {statsError}</span>
        <button className="button button-outline" style={{ padding: "3px 8px", fontSize: "10px" }} onClick={fetchStats}>Retry</button>
      </div>
    )}
    <div className="kpi-grid">{kpis.map((kpi) => { const Icon = kpi.icon; return <div className="kpi-card" key={kpi.label}><div className={`kpi-icon ${kpi.tone}`}><Icon size={18} /></div><div className="kpi-label">{kpi.label}</div><div className="kpi-value">{kpi.value}</div><div className="kpi-meta"><span className={`kpi-change ${kpi.tone}`}>{kpi.change}</span><span>{kpi.note}</span></div></div> })}</div>
    <div className="content-grid two-col"><section className="panel queue-panel"><div className="panel-heading"><div><h2>Live patient queue</h2><p>Updated just now · 5 departments active</p></div><button className="button button-ghost" onClick={() => onNavigate("Queue Management")}>Manage queue <ArrowRight size={15} /></button></div><div className="queue-list">{queues.map((queue) => <div className="queue-row" key={queue.department}><div className="department-mark">{queue.department.slice(0, 1)}</div><div className="queue-main"><div className="queue-title"><strong>{queue.department}</strong><StatusBadge tone={queue.status === "Priority" ? "red" : queue.status === "Busy" ? "amber" : "green"}>{queue.status}</StatusBadge></div><span>{queue.doctor}</span><div className="queue-progress"><span style={{ width: `${queue.progress}%` }} /></div></div><div className="queue-stat"><strong>{queue.waiting}</strong><span>waiting</span></div><div className="queue-stat hide-mobile"><strong>{queue.token}</strong><span>current token</span></div><div className="queue-stat eta"><strong>{queue.eta}</strong><span>estimated wait</span></div><button className="icon-button" aria-label={`More options for ${queue.department}`} onClick={() => onNavigate("Queue Management")}><MoreHorizontal size={17} /></button></div>)}</div></section>
      <AiTriagePanel patient={false} onNavigate={onNavigate} />
    </div>
    </>}
    <AppointmentManagement role={role} />
  </>
}

function GenericView({ view, onNavigate }: { view: ViewKey; onNavigate: (view: ViewKey) => void }) {
  const descriptions: Record<string, string> = { "Patient Check-In": "Verify patients, generate tokens and guide them to their appointment.", "AI Receptionist": "Assist patients with appointments, directions and staff handoff.", "Appointments": "Manage the hospital schedule, rescheduling and appointment status.", "Queue Management": "Monitor department queues and keep wait times moving.", Navigation: "Help patients find departments with clear indoor directions.", "Vision Monitor": "Review AI-assisted occupancy and queue observations.", Alerts: "Review safety signals and coordinate staff verification.", Patients: "Search front-desk patient records and upcoming visits.", Doctors: "View doctor availability, rooms and department load.", Analytics: "Understand reception performance across the hospital.", Settings: "Configure hospital, AI, vision and notification preferences.", Kiosk: "Launch the patient-facing touchscreen experience." }
  return <><PageHeader title={view} action={view === "Alerts" ? <button className="button button-danger" onClick={() => onNavigate("Vision Monitor")}><Video size={16} /> View camera</button> : <button className="button button-primary" onClick={() => onNavigate("Appointments")}><Zap size={16} /> Open appointments</button>} /><p className="page-subtitle">{descriptions[view]}</p><div className="feature-grid"><div className="panel feature-hero"><div className="feature-hero-icon"><HeartPulse size={24} /></div><h2>{view === "Alerts" ? "AI-assisted safety signals" : `${view} workspace`}</h2><p>{view === "Alerts" ? "Potential urgent situations are surfaced for trained staff to verify. AI observations never replace clinical judgment." : "This operational workspace is ready for your hospital team. Connect your backend APIs when moving from prototype to production."}</p><div className="feature-actions"><button className="button button-primary" onClick={() => onNavigate("Dashboard")}>Return to dashboard <ArrowRight size={15} /></button><button className="button button-outline" onClick={() => onNavigate("Kiosk")}>Open kiosk mode</button></div></div><div className="panel summary-panel"><h2>Today at a glance</h2>{[["Active patients", "936", "green"], ["Waiting across queues", "87", "amber"], ["Staff notifications", "3", "red"], ["Systems status", "Operational", "blue"]].map(([label, value, tone]) => <div className="summary-row" key={label}><span>{label}</span><strong className={`text-${tone}`}>{value}</strong></div>)}</div></div><div className="content-grid two-col"><section className="panel"><div className="panel-heading"><div><h2>Operational updates</h2><p>Fictional demo data from MediCare City Hospital</p></div><button className="icon-button" aria-label="View alerts" onClick={() => onNavigate("Alerts")}><MoreHorizontal size={17} /></button></div><div className="update-list">{["Cardiology queue is moving 12% faster than yesterday", "3 new appointments confirmed for the afternoon", "Vision monitor checked Reception Area 01", "Staff handoff queue has 3 people waiting"].map((item, index) => <div className="update-item" key={item}><div className={`update-icon tone-${index}`}><Check size={15} /></div><div><strong>{item}</strong><span>{index + 1} hour{index ? "s" : ""} ago · MediFront system</span></div></div>)}</div></section><section className="panel safety-note"><div className="note-icon"><CircleHelp size={20} /></div><h2>Safety by design</h2><p>AI receptionist and vision features provide assistance signals only. Clinical assessment and final decisions always belong to qualified hospital staff.</p><button className="button button-outline" onClick={() => onNavigate("Settings")}>Review safety settings <ArrowRight size={15} /></button></section></div></>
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
      kiosk: "Kiosk", checkin: "Patient Check-In", appointments: "Appointments",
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
  const filteredNav = useMemo(() => navGroups.map((group) => ({ ...group, items: group.items.filter((item) => visibleTo(role, item.label) && item.label.toLowerCase().includes(search.toLowerCase())) })).filter((group) => group.items.length), [search, role])
  if (isKiosk) return <KioskView onNavigate={nav} role={role} />
  return <div className="app-shell"><aside className={`sidebar ${mobileNav ? "open" : ""}`}><div className="brand"><div className="brand-mark"><Hospital size={19} /></div><div><strong>MEDIFRONT <span>AI</span></strong><small>{roleTitle} portal</small></div><button className="mobile-close icon-button" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={18} /></button></div><div className="sidebar-search"><Search size={15} /><input placeholder="Search menu" value={search} onChange={(e) => setSearch(e.target.value)} /></div><nav>{filteredNav.map((group) => <div className="nav-group" key={group.label}><p>{group.label}</p>{group.items.map(({ label, icon: Icon }) => <button key={label} className={`nav-item ${activeView === label ? "active" : ""}`} onClick={() => nav(label)}><Icon size={17} /><span>{label}</span></button>)}</div>)}<div className="nav-group"><p>System</p><button className={`nav-item ${activeView === "Settings" ? "active" : ""}`} onClick={() => nav("Settings")}><Settings size={17} /><span>Settings</span></button><button className="nav-item" onClick={() => nav("Kiosk")}><LayoutDashboard size={17} /><span>Open kiosk mode</span></button></div></nav><div className="sidebar-bottom"><div className="system-status"><span className="live-dot" /><div><strong>Systems operational</strong><span>All services healthy</span></div></div><div className="profile"><div className="avatar">{initials}</div><div><strong>{displayName}</strong><span>{roleTitle}</span></div></div></div></aside><div className={`sidebar-overlay ${mobileNav ? "show" : ""}`} onClick={() => setMobileNav(false)} /><main className="main"><header className="topbar"><div className="topbar-left"><button className="menu-button icon-button" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={20} /></button><div className="crumb"><a href="/account" aria-label={"My account, " + roleTitle} style={{background: details?.background, color: details?.color, borderRadius: 20, padding: "6px 12px", fontSize: 13, fontWeight: 700}}>{roleTitle}</a><ArrowRight size={13} /><span>{activeView}</span></div></div><div className="topbar-actions"><div className="global-search"><Search size={16} /><input placeholder="Filter menu..." value={search} onChange={(e) => setSearch(e.target.value)} /></div><button className="language-button" onClick={() => nav("Settings")}><Languages size={16} /> EN <ChevronDown size={13} /></button><button className="icon-button notification" aria-label="Notifications" onClick={() => nav("Alerts")}><Bell size={18} /></button><div className="profile-menu"><button className="top-profile" aria-expanded={profileMenuOpen} aria-haspopup="menu" onClick={() => setProfileMenuOpen((open) => !open)}><div className="avatar small">{initials}</div><div><strong>{displayName}</strong><span>{roleTitle}</span></div><ChevronDown size={15} /></button>{profileMenuOpen && <div className="profile-popover" role="menu"><div className="profile-menu-label">Signed in as {roleTitle}</div>{userEmail && <div style={{ padding: "0 9px 6px", fontSize: "10px", color: "#8b9aaa", wordBreak: "break-all" }}>{userEmail}</div>}<button className="profile-menu-item" role="menuitem" onClick={() => setTheme(theme === "light" ? "dark" : "light")}>{theme === "light" ? <Moon size={15} /> : <Sun size={15} />} {theme === "light" ? "Dark mode" : "Light mode"}</button><a href="/account" className="profile-menu-item" role="menuitem">My account &amp; role</a><div className="profile-menu-divider" /><LogoutButton /></div>}</div></div></header><div className="main-content">
  {activeView === "Dashboard" && <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
    <div><strong className="text-lg">{roleTitle} portal</strong><p className="text-sm">Signed in as {displayName}</p></div>
    <a href="/account" className="button button-outline">My account &amp; role</a>
  </div>}
  {role && (role !== "patient" || ["Dashboard", "Patient Check-In", "Queue Management", "Alerts", "AI Receptionist", "Appointments"].includes(activeView)) && (
    <Reception key={role} role={role} camera={activeView === "AI Receptionist"} />
  )}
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
    </>
  ) : activeView === "Appointments" && role ? (
    <AppointmentManagement role={role} />
  ) : (
    <GenericView view={activeView} onNavigate={nav} />
  )}
</div><div className="mobile-bottom-nav">{[{ label: "Dashboard", icon: LayoutDashboard }, { label: "Appointments", icon: CalendarDays }, { label: "Alerts", icon: AlertTriangle }, { label: "Kiosk", icon: Hospital }].map(({ label, icon: Icon }) => <button key={label} className={activeView === label ? "active" : ""} onClick={() => nav(label as ViewKey)}><Icon size={18} /><span>{label}</span></button>)}</div></main></div>
}
