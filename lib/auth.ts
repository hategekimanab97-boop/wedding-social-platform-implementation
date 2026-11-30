import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { portalFor, type Role, type SessionContext } from '@/lib/types'

export const getSessionContext = cache(async (): Promise<SessionContext | null> => {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const [{ data: membership }, { data: profile }] = await Promise.all([
    supabase.from('wedding_members').select('wedding_id, role').eq('user_id', user.id).limit(1).maybeSingle(),
    supabase.from('profiles').select('id, full_name, avatar_path').eq('id', user.id).maybeSingle(),
  ])
  if (!membership || !profile) return null

  return {
    userId: user.id,
    email: user.email ?? '',
    role: membership.role as Role,
    weddingId: membership.wedding_id,
    profile,
  }
})

export async function requirePortal(portal: 'guest' | 'couple') {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const ctx = await getSessionContext()
  if (!ctx) redirect('/auth/error?reason=no-access')

  const allowed = portal === 'guest' ? ctx.role === 'GUEST' : ctx.role === 'BRIDE' || ctx.role === 'GROOM'
  if (!allowed) redirect(portalFor(ctx.role))
  return ctx
}
