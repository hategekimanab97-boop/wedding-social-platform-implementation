import type { Metadata } from 'next'
import { GalleryManager } from '@/components/couple/gallery/gallery-manager'

export const metadata: Metadata = { title: 'Gallery management' }

export default function CoupleGalleryPage() {
  return <GalleryManager />
}
