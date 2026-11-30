import { redirect } from 'next/navigation'
import { getSessionContext } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { portalFor } from '@/lib/types'

export default async function Home() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const ctx = await getSessionContext()
  if (!ctx) redirect('/auth/error?reason=no-access')
  redirect(portalFor(ctx.role))
}
