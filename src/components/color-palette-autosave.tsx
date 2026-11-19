'use client'

import { useState, useTransition } from 'react'

const COLOR_PALETTE = [
  '#6366F1', '#8B5CF6', '#EC4899', '#EF4444',
  '#F97316', '#EAB308', '#22C55E', '#14B8A6',
  '#06B6D4', '#3B82F6', '#64748B', '#A3A3A3',
]

interface ColorPaletteAutoSaveProps {
  branchId: string
  currentColor?: string | null
  action: (branchId: string, color: string | null) => Promise<void>
  label?: string
}

export function ColorPaletteAutoSave({ branchId, currentColor, action, label = 'Couleur' }: ColorPaletteAutoSaveProps) {
  const [selected, setSelected] = useState<string | null>(currentColor ?? null)
  const [isPending, startTransition] = useTransition()
  const [saved, setSaved] = useState(false)

  function pick(color: string | null) {
    const next = color === selected ? null : color
    setSelected(next)
    setSaved(false)
    startTransition(async () => {
      await action(branchId, next)
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    })
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <label className="text-xs text-muted-foreground">{label}</label>
        {isPending && <span className="text-xs text-muted-foreground">…</span>}
        {saved && !isPending && <span className="text-xs text-green-600">✓</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          title="Automatique"
          onClick={() => pick(null)}
          disabled={isPending}
          className="w-7 h-7 rounded-full border-2 flex items-center justify-center"
          style={{
            background: `conic-gradient(${COLOR_PALETTE.slice(0, 6).join(', ')})`,
            borderColor: selected === null ? '#000' : 'transparent',
            boxShadow: selected === null ? '0 0 0 2px #fff, 0 0 0 4px #000' : 'none',
            opacity: isPending ? 0.5 : 1,
          }}
        />
        {COLOR_PALETTE.map((hex) => (
          <button
            key={hex}
            type="button"
            title={hex}
            onClick={() => pick(hex)}
            disabled={isPending}
            className="w-7 h-7 rounded-full border-2 transition-transform hover:scale-110"
            style={{
              background: hex,
              borderColor: selected === hex ? '#000' : 'transparent',
              boxShadow: selected === hex ? '0 0 0 2px #fff, 0 0 0 4px #000' : 'none',
              opacity: isPending ? 0.5 : 1,
            }}
          />
        ))}
      </div>
    </div>
  )
}
