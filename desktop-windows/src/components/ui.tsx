import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { AVATAR_COLORS, COLOR_PALETTE } from '../lib/colors'
import { useAvatarSrc } from '../lib/avatars'

/** Texte noir ou blanc selon la clarté du fond (couleurs libres des membres). */
export function readableOn(hex: string): string {
  const m = hex.match(/^#?([0-9a-f]{6})$/i)
  if (!m) return '#fff'
  const n = parseInt(m[1], 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62 ? '#0F172A' : '#fff'
}

/** Écrans de connexion : couleur du compte (#RRGGBB) appliquée à ce bloc seulement. */
export const accentStyle = (hex: string | null): CSSProperties | undefined => hex
  ? { '--accent': hex, '--accent-rgb': [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).join(', '), '--accent-fg': readableOn(hex) } as CSSProperties
  : undefined

export function Avatar({ name, size = 34, colorIndex = 0, hex, src: given, id }: { name: string; size?: number; colorIndex?: number; hex?: string | null; src?: string | null; id?: string | null }) {
  const found = useAvatarSrc(id, name)
  const src = given ?? found
  if (src) return <img className="avatar" src={src} alt={name} title={name} style={{ width: size, height: size, objectFit: 'cover' }} />
  const pal = AVATAR_COLORS[colorIndex % AVATAR_COLORS.length]
  const bg = hex || pal.bg
  const fg = hex ? readableOn(hex) : pal.fg
  return (
    <span className="avatar" style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.35 }}>
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  )
}

/** Photo de la personne si elle en a une, sinon pastille de couleur. */
export function PersonDot({ id, name, color, size = 16 }: { id?: string | null; name?: string; color?: string | null; size?: number }) {
  const src = useAvatarSrc(id, name)
  return src
    ? <img src={src} alt={name ?? ''} title={name} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
    : <span className="dot8" title={name} style={{ background: color ?? '#94a3b8' }} />
}

export function Card({ children, className = '', style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return <div className={`tt-card ${className}`} style={style}>{children}</div>
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="section-label">{children}</div>
}

export function StatusBadge({ label, tone = 'accent' }: { label: string; tone?: 'accent' | 'blue' }) {
  return <span className={`status-badge status-${tone}`}>{label}</span>
}

export function BudgetBar({ pct, height = 6 }: { pct: number; height?: number }) {
  return (
    <div className="budget-bar" style={{ height, borderRadius: height / 2 }}>
      <div
        className={`budget-bar-fill${pct > 90 ? ' over' : ''}`}
        style={{ width: `${Math.min(Math.max(pct, 0), 100)}%`, borderRadius: height / 2 }}
      />
    </div>
  )
}

export function ColorPalette({ value, onChange, label = 'Couleur' }: { value: string | null; onChange: (c: string | null) => void; label?: string }) {
  return (
    <div className="color-palette">
      <span className="field-label-sm">{label}</span>
      <div className="color-palette-row">
        <button type="button" title="Couleur automatique" className={`swatch swatch-auto${value == null ? ' selected' : ''}`} onClick={() => onChange(null)}>
          ✦
        </button>
        {COLOR_PALETTE.map(hex => (
          <button
            type="button"
            key={hex}
            className={`swatch${value === hex ? ' selected' : ''}`}
            style={{ background: hex }}
            onClick={() => onChange(hex)}
          >
            {value === hex && '✓'}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Modal({ open, onClose, children, width = 460 }: { open: boolean; onClose: () => void; children: ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" style={{ width }} onMouseDown={e => e.stopPropagation()}>
        {children}
      </div>
    </div>
  )
}

export function ConfirmDialog({ open, title, message, confirmLabel, danger, onConfirm, onCancel }: {
  open: boolean; title: string; message: string; confirmLabel: string; danger?: boolean
  onConfirm: () => void; onCancel: () => void
}) {
  return (
    <Modal open={open} onClose={onCancel} width={360}>
      <div className="confirm">
        <h3>{title}</h3>
        <p>{message}</p>
        <div className="confirm-actions">
          <button className="btn btn-bordered" onClick={onCancel}>Annuler</button>
          <button className={`btn ${danger ? 'btn-danger' : 'btn-accent'}`} onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </Modal>
  )
}

export function Field({ label, children, style }: { label: string; children: ReactNode; style?: React.CSSProperties }) {
  return (
    <label className="field" style={style}>
      <span className="field-label">{label}</span>
      {children}
    </label>
  )
}

export function Spinner() {
  return <span className="spinner" />
}
