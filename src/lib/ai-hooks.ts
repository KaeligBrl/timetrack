/**
 * Chrono IA : réglages Claude Code (hooks) qui démarrent/arrêtent le temps IA
 * d'une tâche. Fichier identique dans desktop-windows/src/lib.
 * À coller dans `.claude/settings.local.json` du dossier du site.
 */
export function aiHooksSettings(supabaseUrl: string, anonKey: string, token: string): string {
  const call = (action: 'start' | 'stop') =>
    `curl -s -m 5 -X POST '${supabaseUrl}/rest/v1/rpc/ai_timer' -H 'apikey: ${anonKey}' -H 'Content-Type: application/json' -d '{"p_token":"${token}","p_action":"${action}"}' >/dev/null 2>&1 || true`
  const hook = (action: 'start' | 'stop') => [{ hooks: [{ type: 'command', command: call(action) }] }]
  return JSON.stringify({ hooks: { UserPromptSubmit: hook('start'), Stop: hook('stop'), SessionEnd: hook('stop') } }, null, 2)
}
