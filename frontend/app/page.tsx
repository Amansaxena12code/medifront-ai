import { getCurrentProfile, getCurrentUser } from "@/lib/auth/server"
import { redirect } from "next/navigation"

export default async function Page({ searchParams }: { searchParams: Promise<{ signedIn?: string }> }) {
  const user = await getCurrentUser()
  if (!user) redirect((await searchParams).signedIn ? '/login?error=session' : '/login')

  const profile = await getCurrentProfile()
  if (!profile) redirect('/unauthorized')

  redirect(`/${profile.role}/dashboard`)
}
