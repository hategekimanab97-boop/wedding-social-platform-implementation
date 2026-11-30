import type { Metadata } from 'next'
import { GuestGalleryView } from '@/components/gallery/guest-gallery-view'

export const metadata: Metadata = { title: 'Gallery' }

export default function GuestGalleryPage() {
  return <GuestGalleryView />
}
