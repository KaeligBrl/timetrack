/**
 * Chrono IA : adresse du connecteur Sheb'app à ajouter dans Claude
 * (Paramètres › Connecteurs › Ajouter un connecteur personnalisé) et son état.
 * Fichier identique dans desktop-windows/src/lib.
 */
export function aiConnectorUrl(webOrigin: string, token: string): string {
  return `${webOrigin.replace(/\/$/, '')}/api/mcp/${token}`
}

export type AiStatus = { has_key: boolean; created_at: string | null; last_seen_at: string | null }

/** Au-delà de ce délai sans nouvelles de Claude, le connecteur est considéré déconnecté. */
export const AI_CONNECTED_DAYS = 7

export type AiState = 'none' | 'never' | 'connected' | 'disconnected'

export function aiState(s: AiStatus | null, now = Date.now()): AiState {
  if (!s || !s.has_key) return 'none'
  if (!s.last_seen_at) return 'never'
  return now - new Date(s.last_seen_at).getTime() <= AI_CONNECTED_DAYS * 86400_000 ? 'connected' : 'disconnected'
}

export function aiStateLabel(s: AiStatus | null, now = Date.now()): string {
  const st = aiState(s, now)
  const when = s?.last_seen_at ? new Date(s.last_seen_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Paris' }) : ''
  if (st === 'none') return 'Pas de connecteur'
  if (st === 'never') return 'Jamais connecté : ajoute l’adresse dans Claude'
  if (st === 'connected') return `Connecté · dernière connexion ${when}`
  return `Déconnecté · plus de nouvelles depuis le ${when}`
}

/** « 1:02:03 » → toujours h:mm:ss, pour le chrono IA en direct. */
export function formatClock(totalSeconds: number): string {
  const t = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}
