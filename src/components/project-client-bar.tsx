import { headers } from 'next/headers'
import { untypedClient } from '@/lib/reports'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { setProjectClientInfoAction, setProjectShareAction } from '@/app/(app)/projects/[id]/actions'
import { CopyLinkButton } from '@/components/copy-link-button'

type Row = { share_token: string | null; tjm: number | null; contact_name: string | null; contact_email: string | null; contact_phone: string | null; client_notes: string | null }

export async function ProjectClientBar({ projectId, projectSlug }: { projectId: string; projectSlug: string }) {
  const sb = await untypedClient()
  const { data } = await sb.from('projects').select('share_token, tjm, contact_name, contact_email, contact_phone, client_notes').eq('id', projectId).maybeSingle()
  const row = (data ?? {}) as Partial<Row>
  const token = row.share_token ?? null
  const h = await headers()
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? ''
  const proto = h.get('x-forwarded-proto') ?? 'https'
  const link = token ? `${process.env.NEXT_PUBLIC_SITE_URL ?? `${proto}://${host}`}/suivi/${token}` : ''
  const tjm = row.tjm == null ? null : Number(row.tjm)
  const summary = [row.contact_name, row.contact_email, row.contact_phone].filter(Boolean).join(' · ')

  return (
    <Card>
      <CardContent className="space-y-3 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Client</span>
          {tjm != null ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs">TJM {tjm.toLocaleString('fr-FR')} €/j</span> : <span className="text-xs text-muted-foreground">TJM non renseigné</span>}
          {summary && <span className="truncate text-xs text-muted-foreground">{summary}</span>}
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
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-medium">✎ Fiche client</summary>
          <form action={setProjectClientInfoAction} className="mt-3 grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="project_id" value={projectId} />
            <input type="hidden" name="project_slug" value={projectSlug} />
            <Input name="tjm" type="number" min="0" step="1" placeholder="TJM négocié (€ HT / jour)" defaultValue={tjm ?? ''} />
            <Input name="contact_name" placeholder="Contact" defaultValue={row.contact_name ?? ''} />
            <Input name="contact_email" type="email" placeholder="E-mail" defaultValue={row.contact_email ?? ''} />
            <Input name="contact_phone" placeholder="Téléphone" defaultValue={row.contact_phone ?? ''} />
            <Input name="client_notes" placeholder="Notes" defaultValue={row.client_notes ?? ''} className="sm:col-span-2" />
            <div><Button type="submit" size="sm">Enregistrer</Button></div>
          </form>
        </details>
      </CardContent>
    </Card>
  )
}
