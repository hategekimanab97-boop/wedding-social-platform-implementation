import type { Metadata } from 'next'
import { StoriesView } from '@/components/guest/stories/stories-view'

export const metadata: Metadata = { title: 'Stories' }

export default function StoriesPage() {
  return <StoriesView />
}
