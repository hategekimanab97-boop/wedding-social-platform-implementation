import { NextResponse, type NextRequest } from 'next/server'
import { requestOrigin } from '@/lib/request-origin'

export async function POST(request: NextRequest) {
  if (request.headers.get('origin') !== requestOrigin(request)) return new Response('Invalid origin', { status: 403 })
  const response = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'private, no-store' } })
  response.cookies.set('recovery-user', '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/auth/reset-password', maxAge: 0 })
  return response
}
