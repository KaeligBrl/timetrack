'use client'
import { useState } from 'react'
import { Button } from '@/components/ui/button'

export function CopyLinkButton({ value }: { value: string }) {
  const [ok, setOk] = useState(false)
  return (
    <Button type="button" size="sm" variant="outline" onClick={async () => {
      try { await navigator.clipboard.writeText(value); setOk(true); setTimeout(() => setOk(false), 1500) } catch { /* */ }
    }}>{ok ? '✓ Copié' : 'Copier'}</Button>
  )
}
