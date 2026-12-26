import Link from 'next/link'
import { requireUser, getCurrentProfile } from '@/lib/auth/server'
import { LogoutButton } from '@/components/auth/logout-button'

export default async function Account() {
  const user = await requireUser()
  const profile = await getCurrentProfile()
  return <main className="mx-auto max-w-xl p-8">
    <section className="panel space-y-4 p-6">
      <h1 className="text-2xl font-bold">My MediFront account</h1>
      <p>Email: {user.email}</p>
      <p>Email confirmation: {user.email_confirmed_at ? 'Confirmed' : 'Pending'}</p>
      <p>Profile ID: {user.id}</p>
      <p>Role: {profile?.role}</p>
      <Link className="button button-primary" href="/">Open dashboard</Link>
      <LogoutButton />
    </section>
  </main>
}
