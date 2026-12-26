import { notFound, redirect } from 'next/navigation'
import { AuthShell } from '@/components/auth/auth-shell'
import { LoginForm } from '@/components/auth/login-form'
import { getCurrentProfile, getCurrentUser } from '@/lib/auth/server'

export const metadata = {
  robots: { index: false, follow: false },
  referrer: 'no-referrer' as const,
}

export default async function StaffLogin({ params, searchParams }: {
  params: Promise<{ portal: string }>
  searchParams: Promise<{ signedIn?: string }>
}) {
  const { portal } = await params
  const portals = [
    { role: 'doctor', name: 'Doctor', path: process.env.STAFF_DOCTOR_PATH },
    { role: 'receptionist', name: 'Receptionist', path: process.env.STAFF_RECEPTIONIST_PATH },
    { role: 'admin', name: 'Admin', path: process.env.STAFF_ADMIN_PATH },
  ] as const
  const match = portals.find(entry => entry.path && entry.path === portal)
  if (!match) notFound()

  const user = await getCurrentUser()
  const profile = user ? await getCurrentProfile() : null
  if (profile?.role === match.role || profile?.staff_roles?.includes(match.role)) redirect('/' + match.role + '/dashboard')
  const attempted = (await searchParams).signedIn === '1'

  return (
    <AuthShell eyebrow="Staff access" title={match.name + ' sign in'}
      description={'Use your assigned ' + match.role + ' account.'}
      footer="Contact your hospital administrator for access.">
      {user ? <p role="alert" className="mb-4 text-sm text-amber-800">
        Your current account does not have this role. Use another browser profile to keep both sessions open.
      </p> : attempted && <p role="alert">Session unavailable. Allow cookies and try again.</p>}
      <LoginForm staff />
    </AuthShell>
  )
}
