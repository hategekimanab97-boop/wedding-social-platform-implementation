'use client'

import { useState } from 'react'
import { Loader2, LogOut } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'

export function SignOutButton({
  variant = 'outline',
  scope = 'local',
  label = 'Log out',
  className,
}: {
  variant?: 'outline' | 'link' | 'ghost' | 'destructive'
  scope?: 'local' | 'global'
  label?: string
  className?: string
}) {
  const [loading, setLoading] = useState(false)
  return (
    <Button
      variant={variant}
      className={className}
      disabled={loading}
      onClick={async () => {
        setLoading(true)
        await createClient().auth.signOut({ scope })
        window.location.assign('/auth/login')
      }}
    >
      {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : <LogOut aria-hidden="true" />}
      {label}
    </Button>
  )
}
