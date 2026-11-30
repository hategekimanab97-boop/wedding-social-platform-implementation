import { Skeleton } from '@/components/ui/skeleton'

export function PageLoading() {
  return (
    <div className="flex flex-col gap-4 p-4 md:p-8" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-9 w-48" />
      <div className="flex gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="size-16 rounded-full" />
        ))}
      </div>
      <Skeleton className="h-64 w-full rounded-2xl" />
    </div>
  )
}
