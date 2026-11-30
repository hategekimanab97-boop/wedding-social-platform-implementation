import { requirePortal } from '@/lib/auth'
import { PortalProvider } from '@/components/portal/portal-context'
import { CoupleShell } from '@/components/couple/couple-shell'

export default async function CoupleLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requirePortal('couple')
  return (
    <PortalProvider value={ctx}>
      <CoupleShell>{children}</CoupleShell>
    </PortalProvider>
  )
}
