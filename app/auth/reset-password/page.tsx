import { cookies } from 'next/headers'
import { createClient } from '@/lib/supabase/server'
import { ResetPasswordForm } from '@/components/auth/reset-password-form'
import { validRecoveryCookie } from '@/lib/recovery-cookie'

export default async function ResetPasswordPage() {
  const recoveryUser = (await cookies()).get('recovery-user')?.value
  const { data } = await (await createClient()).auth.getUser()
  return <ResetPasswordForm hasRecovery={Boolean(data.user && validRecoveryCookie(recoveryUser, data.user.id))} />
}
