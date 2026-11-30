import { requirePortal } from '@/lib/auth'
import { PortalProvider } from '@/components/portal/portal-context'
import { GuestShell } from '@/components/guest/guest-shell'

export default async function GuestLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePortal('guest')
  return (
    <PortalProvider value={ctx}>
      <GuestShell>{children}</GuestShell>
    </PortalProvider>
  )
}
