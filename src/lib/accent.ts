/** Couleur du profil (#RRGGBB) → variables shadcn --primary / --ring (format « h s% l% »). */
export function accentVars(hex: string | null): string | null {
  const m = hex?.match(/^#?([0-9a-f]{6})$/i)
  if (!m) return null
  const n = parseInt(m[1], 16)
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0, s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    h *= 60
  }
  const hsl = `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return `--primary: ${hsl}; --ring: ${hsl}; --primary-foreground: ${lum > 0.6 ? '222 47% 11%' : '0 0% 100%'};`
}
