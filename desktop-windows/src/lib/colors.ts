export const COLOR_PALETTE = [
  '#6366F1', '#8B5CF6', '#EC4899', '#EF4444', '#F97316', '#EAB308',
  '#22C55E', '#14B8A6', '#06B6D4', '#3B82F6', '#64748B', '#A3A3A3',
]

export const AVATAR_COLORS: { bg: string; fg: string }[] = [
  { bg: '#ECEEFE', fg: '#7C3AED' },
  { bg: '#CCFBF1', fg: '#0D9488' },
  { bg: '#FEF3C2', fg: '#D97706' },
  { bg: '#FEE1E1', fg: '#DC2626' },
  { bg: '#DBF1FF', fg: '#078CD1' },
]

function hashName(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function resolvedColor(hex: string | null | undefined, name: string): string {
  if (hex) return hex
  return COLOR_PALETTE[hashName(name) % COLOR_PALETTE.length]
}
