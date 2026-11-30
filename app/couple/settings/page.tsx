import type { Metadata } from 'next'
import { CeremonySettings } from '@/components/couple/ceremony-settings'

export const metadata: Metadata = { title: 'Ceremony settings' }

export default function SettingsPage() {
  return <CeremonySettings />
}
