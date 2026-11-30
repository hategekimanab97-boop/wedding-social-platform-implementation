import type { Metadata } from 'next'
import { Suspense } from 'react'
import { CoupleInvitationForm } from '@/components/auth/couple-invitation-form'

export const metadata: Metadata = { title: 'Couple onboarding' }

export default function CoupleInvitationPage() {
  return (
    <Suspense>
      <CoupleInvitationForm />
    </Suspense>
  )
}
