'use client'

import { useState } from 'react'

const COLOR_PALETTE = [
  '#6366F1', '#8B5CF6', '#EC4899', '#EF4444',
  '#F97316', '#EAB308', '#22C55E', '#14B8A6',
  '#06B6D4', '#3B82F6', '#64748B', '#A3A3A3',
]

interface ColorPaletteEditProps {
  currentColor?: string | null
  inputName?: string
  label?: string
}

export function ColorPaletteEdit({ currentColor, inputName = 'color', label = 'Couleur' }: ColorPaletteEditProps) {
  const [selected, setSelected] = useState<string | null>(currentColor ?? null)

  return (
    <div className="space-y-1.5">
      <label className="text-xs text-muted-foreground">{label}</label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          title="Automatique"
          onClick={() => setSelected(null)}
          className="w-7 h-7 rounded-full border-2 flex items-center justify-center text-xs"
          style={{
            background: `conic-gradient(${COLOR_PALETTE.slice(0, 6).join(', ')})`,
            borderColor: selected === null ? '#000' : 'transparent',
            boxShadow: selected === null ? '0 0 0 2px #fff, 0 0 0 4px #000' : 'none',
          }}
        />
        {COLOR_PALETTE.map((hex) => (
          <button
            key={hex}
            type="button"
            title={hex}
            onClick={() => setSelected(hex === selected ? null : hex)}
            className="w-7 h-7 rounded-full border-2 transition-transform hover:scale-110"
            style={{
              background: hex,
              borderColor: selected === hex ? '#000' : 'transparent',
              boxShadow: selected === hex ? '0 0 0 2px #fff, 0 0 0 4px #000' : 'none',
            }}
          />
        ))}
      </div>
      <input type="hidden" name={inputName} value={selected ?? ''} />
    </div>
  )
}
