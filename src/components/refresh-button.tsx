'use client'
import { useTransition } from 'react'
import { useRouter } from 'next/navigation'

export function RefreshButton({ title = 'Actualiser' }: { title?: string }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <button type="button" title={title} disabled={pending} onClick={() => start(() => router.refresh())}
      className="flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground">
      <span className={pending ? 'animate-spin' : ''}>↻</span>
    </button>
  )
}
