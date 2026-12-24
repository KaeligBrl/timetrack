/**
 * Chrono IA : réglage Claude Code global (hooks). Quand Claude utilise un outil
 * WP Vibe (paramètre `site_url`), le chrono IA de la tâche reliée à ce site démarre ;
 * il s'arrête quand Claude a fini de répondre. Aucun token consommé.
 * À fusionner dans `~/.claude/settings.json`. Fichier identique dans desktop-windows/src/lib.
 */
export function aiHooksSettings(supabaseUrl: string, anonKey: string, token: string): string {
  const py = [
    'import sys,json,urllib.request as u',
    'try:',
    ' a=sys.argv[1]; d=json.load(sys.stdin); s=(d.get("tool_input") or {}).get("site_url") if a=="start" else None',
    ' if a=="stop" or s:',
    `  u.urlopen(u.Request("${supabaseUrl}/rest/v1/rpc/ai_site_timer",json.dumps({"p_token":"${token}","p_action":a,"p_site":s}).encode(),{"apikey":"${anonKey}","Content-Type":"application/json"}),timeout=3)`,
    'except Exception: pass',
  ].join('\n')
  const cmd = (action: 'start' | 'stop') => `python3 -c '${py}' ${action}`
  const hook = (action: 'start' | 'stop', matcher?: string) => [{ ...(matcher ? { matcher } : {}), hooks: [{ type: 'command', command: cmd(action), timeout: 5 }] }]
  return JSON.stringify({ hooks: { PreToolUse: hook('start', 'mcp__.*'), Stop: hook('stop'), SessionEnd: hook('stop') } }, null, 2)
}
