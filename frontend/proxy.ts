import { createServerClient } from '@supabase/ssr'
import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import { getSupabaseAnonKey, getSupabaseUrl } from '@/lib/supabase/env'

export async function proxy(request: NextRequest) {
  // Keep local dev pages and their JavaScript on the same trusted origin.
  const host = request.headers.get('host')?.split(':')[0]
  if (process.env.NODE_ENV === 'development' && host?.startsWith('169.254.') &&
      request.method === 'GET' && request.headers.get('accept')?.includes('text/html')) {
    // Next can turn a loopback Location into a relative redirect in dev.
    const path = ['/register', '/signup', '/forgot-password'].includes(request.nextUrl.pathname)
      ? request.nextUrl.pathname : '/login'
    const local = 'http://127.0.0.1:3000' + path
    return new NextResponse(
      `<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${local}">
       <title>Opening MediFront</title><a href="${local}">Open MediFront on this PC</a>`,
      { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } },
    )
  }

  let response = NextResponse.next({ request })

  const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
      },
    },
  })

  await supabase.auth.getUser()

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}