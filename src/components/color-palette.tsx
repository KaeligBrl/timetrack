'use client'

import { useState } from 'react'

const COLOR_PALETTE = [
  '#6366F1', '#8B5CF6', '#EC4899', '#EF4444',
  '#F97316', '#EAB308', '#22C55E', '#14B8A6',
  '#06B6D4', '#3B82F6', '#64748B', '#A3A3A3',
]

function hashColor(name: string): string {
  let h = 0
  for (let i = 0; i < name.length; i++) h = ((h << 5) - h + name.charCodeAt(i)) | 0
  return COLOR_PALETTE[Math.abs(h) % COLOR_PALETTE.length]
}

interface ColorPaletteProps {
  name?: string
  inputName?: string
  label?: string
  defaultValue?: string
}

export function ColorPalette({ name = '', inputName = 'color', label = 'Couleur (optionnel)', defaultValue }: ColorPaletteProps) {
  const [selected, setSelected] = useState<string | null>(defaultValue ?? null)
  const autoColor = hashColor(name || 'default')

  return (
    <div className="space-y-1.5">
      <label className="text-sm font-medium">{label}</label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          title="Automatique"
          onClick={() => setSelected(null)}
          className="relative w-7 h-7 rounded-full border-2 flex items-center justify-center text-xs"
          style={{
            background: `conic-gradient(${COLOR_PALETTE.slice(0, 6).join(', ')})`,
            borderColor: selected === null ? '#000' : 'transparent',
            outline: selected === null ? '2px solid #fff' : 'none',
            outlineOffset: selected === null ? '1px' : '0',
            boxShadow: selected === null ? '0 0 0 2px #000' : 'none',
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
              outline: selected === hex ? '2px solid #fff' : 'none',
              outlineOffset: selected === hex ? '1px' : '0',
              boxShadow: selected === hex ? '0 0 0 2px #000' : 'none',
            }}
          />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {selected ? `Couleur sélectionnée : ${selected}` : `Couleur automatique : ${autoColor}`}
      </p>
      <input type="hidden" name={inputName} value={selected ?? ''} />
    </div>
  )
}
