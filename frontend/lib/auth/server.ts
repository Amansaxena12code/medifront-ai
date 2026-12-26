import type { User } from '@supabase/supabase-js'
import { cache } from 'react'
import { redirect } from 'next/navigation'

import { createClient } from '@/lib/supabase/server'

export type UserRole = 'patient' | 'doctor' | 'receptionist' | 'admin'

export type Profile = {
  id: string
  full_name: string | null
  phone: string | null
  role: UserRole
  staff_roles?: UserRole[] | null
}

export const getCurrentUser = cache(async (): Promise<User | null> => {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()

  if (error) {
    return null
  }

  return data.user
})

export async function getCurrentProfile(): Promise<Profile | null> {
  const user = await getCurrentUser()
  if (!user) return null

  const supabase = await createClient()

  // Only accept a verified profile for the signed-in identity.
  try {
    const { data: sessionData } = await supabase.auth.getSession()
    const token = sessionData.session?.access_token

    if (token) {
      const baseUrl = (
        process.env.FASTAPI_BASE_URL ||
        process.env.NEXT_PUBLIC_FASTAPI_BASE_URL ||
        'http://127.0.0.1:8000'
      ).replace(/\/+$/, '')

      const response = await fetch(`${baseUrl}/api/v1/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(15000),
      })

      if (response.ok) {
        const payload = (await response.json()) as { profile?: Profile }
        if (payload?.profile?.id === user.id && ['patient', 'doctor', 'receptionist', 'admin'].includes(payload.profile.role)) {
          return payload.profile
        }
      }
    }
  } catch {
    // Offer a retry without exposing backend errors or guessing a role.
  }
  redirect('/profile-unavailable')
}

export async function requireUser(): Promise<User> {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  return user
}

export async function requireRole(role: UserRole): Promise<{ user: User; profile: Profile }> {
  const user = await requireUser()
  const profile = await getCurrentProfile()

  if (!profile || (profile.role !== role && !profile.staff_roles?.includes(role))) {
    redirect('/unauthorized')
  }

  return { user, profile: { ...profile, role } }
}

export async function requireAnyRole(roles: UserRole[]): Promise<{ user: User; profile: Profile }> {
  const user = await requireUser()
  const profile = await getCurrentProfile()

  if (!profile || (profile.role !== 'admin' && !roles.includes(profile.role))) {
    redirect('/unauthorized')
  }

  return { user, profile }
}