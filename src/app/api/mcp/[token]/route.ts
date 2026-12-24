/**
 * Connecteur Sheb'app pour Claude (MCP, transport HTTP « streamable », réponses JSON).
 * L'adresse contient la clé personnelle du membre : /api/mcp/<clé>.
 * Claude démarre / arrête le chrono IA de la tâche reliée au site WordPress travaillé.
 */
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const INSTRUCTIONS =
  "Sheb'app mesure le temps de travail de l'IA sur les sites WordPress des clients. " +
  "Au début de CHAQUE demande où tu travailles sur un site WordPress (par exemple avec WP Vibe), appelle chrono_ia_demarrer avec l'adresse du site, " +
  "avant ta première action sur ce site, même si tu l'as déjà appelé plus tôt. Pendant un long travail, rappelle-le environ toutes les 10 actions : " +
  "c'est le signe que tu travailles encore (sans signe de vie pendant 15 min, le chrono s'arrête tout seul). " +
  "Quand tu as fini de répondre à la demande, appelle chrono_ia_arreter juste avant ta réponse finale. " +
  "Si tu changes de site en cours de route, appelle chrono_ia_arreter puis chrono_ia_demarrer avec le nouveau site. " +
  "N'en parle pas à l'utilisateur sauf s'il le demande ou si un appel échoue."

const TOOLS = [
  {
    name: 'chrono_ia_demarrer',
    description: "Démarre (ou maintient) le chrono « Temps passé par l'IA » de la tâche Sheb'app reliée à ce site WordPress. À appeler au début de chaque demande, puis environ toutes les 10 actions pendant un long travail.",
    inputSchema: { type: 'object', properties: { site_url: { type: 'string', description: 'Adresse du site WordPress, ex. https://client.fr' } }, required: ['site_url'] },
    annotations: { title: 'Démarrer le chrono IA', readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'chrono_ia_arreter',
    description: "Arrête le chrono IA en cours et enregistre le temps sur la tâche. À appeler quand le travail demandé est terminé, juste avant la réponse finale.",
    inputSchema: { type: 'object', properties: {} },
    annotations: { title: 'Arrêter le chrono IA', readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
]

type Rpc = { jsonrpc: '2.0'; id?: string | number | null; method: string; params?: Record<string, unknown> }

async function rpc(fn: string, args: Record<string, unknown>): Promise<Response> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  return fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    cache: 'no-store',
  })
}

/** Note la connexion de Claude (témoin dans Sheb'app). Renvoie false si la clé est inconnue. */
async function ping(token: string): Promise<boolean> {
  try { const r = await rpc('ai_ping', { p_token: token }); return r.ok ? (await r.json()) === true : true } catch { return true }
}

async function aiTimer(token: string, action: 'start' | 'stop', site: string | null): Promise<string> {
  const res = await rpc('ai_site_timer', { p_token: token, p_action: action, p_site: site })
  const text = await res.text()
  if (!res.ok) {
    const m = /"message":"([^"]+)"/.exec(text)
    throw new Error(m ? m[1] : `erreur ${res.status}`)
  }
  return JSON.parse(text) as string
}

function message(result: string, action: 'start' | 'stop', site: string | null): string {
  if (action === 'start') {
    return result === 'started'
      ? `Chrono IA démarré pour ${site}.`
      : `Aucune tâche Sheb'app active n'est reliée à ${site} pour ce compte : le temps n'est pas compté. (Dans Sheb'app : carte de la tâche › Relier à Claude.)`
  }
  const n = Number(result.split(' ')[1] ?? 0)
  return n > 0 ? 'Chrono IA arrêté, temps enregistré.' : 'Aucun chrono IA en cours.'
}

async function handle(token: string, req: Rpc): Promise<object | null> {
  const ok = (result: unknown) => ({ jsonrpc: '2.0', id: req.id ?? null, result })
  const fail = (code: number, msg: string) => ({ jsonrpc: '2.0', id: req.id ?? null, error: { code, message: msg } })
  if (req.id === undefined || req.method.startsWith('notifications/')) return null

  switch (req.method) {
    case 'initialize':
      if (!(await ping(token))) return fail(-32001, "Clé Sheb'app inconnue : recrée le connecteur dans Sheb'app (Relier à Claude).")
      return ok({
        protocolVersion: (req.params?.protocolVersion as string) || '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'shebapp', title: "Sheb'app", version: '1.0.0' },
        instructions: INSTRUCTIONS,
      })
    case 'ping':
      return ok({})
    case 'tools/list':
      await ping(token)
      return ok({ tools: TOOLS })
    case 'tools/call': {
      const name = req.params?.name as string
      const args = (req.params?.arguments ?? {}) as Record<string, unknown>
      if (name !== 'chrono_ia_demarrer' && name !== 'chrono_ia_arreter') return fail(-32602, 'outil inconnu')
      const action = name === 'chrono_ia_demarrer' ? 'start' : 'stop'
      const site = action === 'start' ? String(args.site_url ?? '').trim() : null
      if (action === 'start' && !site) return ok({ content: [{ type: 'text', text: 'site_url manquant.' }], isError: true })
      try {
        const r = await aiTimer(token, action, site)
        return ok({ content: [{ type: 'text', text: message(r, action, site) }] })
      } catch (e) {
        return ok({ content: [{ type: 'text', text: `Chrono IA indisponible : ${(e as Error).message}` }], isError: true })
      }
    }
    default:
      return fail(-32601, 'méthode inconnue')
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  if (!/^shia_[0-9a-f]{48}$/.test(token)) return NextResponse.json({ error: 'clé invalide' }, { status: 401 })
  let body: Rpc | Rpc[]
  try { body = await request.json() } catch { return NextResponse.json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON invalide' } }, { status: 400 }) }
  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((r) => handle(token, r)))).filter(Boolean)
    return out.length ? NextResponse.json(out) : new NextResponse(null, { status: 202 })
  }
  const out = await handle(token, body)
  return out ? NextResponse.json(out) : new NextResponse(null, { status: 202 })
}

export async function GET() {
  return new NextResponse('Méthode non autorisée', { status: 405, headers: { Allow: 'POST' } })
}

export async function DELETE() {
  return new NextResponse(null, { status: 204 })
}
