import { headers } from 'next/headers'
import { getClients, untypedClient } from '@/lib/reports'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { setProjectClientAction, setProjectShareAction } from '@/app/(app)/projects/[id]/actions'
import { CopyLinkButton } from '@/components/copy-link-button'

export async function ProjectClientBar({ projectId, projectSlug }: { projectId: string; projectSlug: string }) {
  const sb = await untypedClient()
  const [clients, { data: row }] = await Promise.all([
    getClients(),
    sb.from('projects').select('client_id, share_token').eq('id', projectId).maybeSingle(),
  ])
  const clientId: string = row?.client_id ?? ''
  const token: string | null = row?.share_token ?? null
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? ''
  const proto = h.get('x-forwarded-proto') ?? 'https'
  const link = token ? `${process.env.NEXT_PUBLIC_SITE_URL ?? `${proto}://${host}`}/suivi/${token}` : ''
  const client = clients.find((c) => c.id === clientId)

  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-3 py-4">
        <form action={setProjectClientAction} className="flex items-center gap-2">
          <input type="hidden" name="project_id" value={projectId} />
          <input type="hidden" name="project_slug" value={projectSlug} />
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Client</span>
          <select name="client_id" defaultValue={clientId} className="h-8 rounded-md border border-input bg-transparent px-2 text-sm">
            <option value="">— Aucun —</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <Button type="submit" size="sm" variant="outline">OK</Button>
        </form>
        {client?.tjm != null && <span className="rounded-full bg-muted px-2 py-0.5 text-xs">TJM {client.tjm.toLocaleString('fr-FR')} €/j</span>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {token ? (
            <>
              <input readOnly value={link} className="h-8 w-72 rounded-md border border-input bg-muted/40 px-2 text-xs" />
              <CopyLinkButton value={link} />
              <form action={setProjectShareAction}>
                <input type="hidden" name="project_id" value={projectId} />
                <input type="hidden" name="project_slug" value={projectSlug} />
                <input type="hidden" name="enable" value="0" />
                <Button type="submit" size="sm" variant="ghost" className="text-destructive">Couper</Button>
              </form>
            </>
          ) : (
            <form action={setProjectShareAction}>
              <input type="hidden" name="project_id" value={projectId} />
              <input type="hidden" name="project_slug" value={projectSlug} />
              <input type="hidden" name="enable" value="1" />
              <Button type="submit" size="sm" variant="outline">🔗 Créer un lien de suivi client</Button>
            </form>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
