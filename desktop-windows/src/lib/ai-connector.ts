/**
 * Chrono IA : adresse du connecteur Sheb'app à ajouter dans Claude
 * (Paramètres › Connecteurs › Ajouter un connecteur personnalisé).
 * Fichier identique dans desktop-windows/src/lib.
 */
export function aiConnectorUrl(webOrigin: string, token: string): string {
  return `${webOrigin.replace(/\/$/, '')}/api/mcp/${token}`
}
