import { AuthShell } from '@/components/auth/auth-shell'
import { LogoutButton } from '@/components/auth/logout-button'

export default function ProfileUnavailable() {
  return (
    <AuthShell
      eyebrow="Account access"
      title="We couldn't load your profile"
      description="Sign-in succeeded, but the dashboard could not retrieve your profile. Check that the backend is running and try again."
      footer={<LogoutButton />}
    >
      <a href="/" className="block rounded-lg bg-[#2878d7] p-3 text-center font-bold text-white">Try again</a>
    </AuthShell>
  )
}
