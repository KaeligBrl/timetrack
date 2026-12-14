/** Rond avec photo de profil, sinon initiale sur la couleur du membre. */
export function PersonAvatar({ name, color, src, size = 28, className = '' }: { name: string; color?: string | null; src?: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size, fontSize: size * 0.4, background: src ? undefined : color || '#64748B' }
  return src
    ? <img src={src} alt={name} title={name} style={style} className={`inline-block shrink-0 rounded-full object-cover ${className}`} />
    : <span title={name} style={style} className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${className}`}>{(name.trim()[0] ?? '?').toUpperCase()}</span>
}
