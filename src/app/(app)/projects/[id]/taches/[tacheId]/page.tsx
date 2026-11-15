import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ChevronLeft } from 'lucide-react'
import { createServerClient } from '@/lib/supabase/server'
import { getBranchById, getHistory } from '@/lib/queries'
import { computeBranchStats } from '@/lib/budget'
import { formatSeconds } from '@/lib/utils'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { updateBranchAction, deleteBranchAction } from './actions'

interface Props {
  params: Promise<{ id: string; tacheId: string }>
}

export default async function TacheDetailPage({ params }: Props) {
  const { id: projectSlug, tacheId } = await params
  const supabase = await createServerClient()

  const branch = await getBranchById(supabase, tacheId)
  if (!branch || branch.project.slug !== projectSlug) notFound()

  // History for this branch only
  const allHistory = await getHistory(supabase, branch.project.id)
  const branchHistory = allHistory.filter((s) => s.branch.id === tacheId)

  // Logged seconds from history
  const logged_seconds = branchHistory.reduce((sum, s) => sum + s.total_seconds, 0)
  const { consumed_pct, remaining_seconds } = computeBranchStats({
    allocated_hours: branch.allocated_hours,
    logged_seconds,
  })

  const { data: { user } } = await supabase.auth.getUser()
  const canEdit = user?.id === branch.project.created_by

  return (
    <div className="space-y-8">
      <div>
        <Link href={`/projects/${projectSlug}`} className="mb-3 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-4 w-4" />
          {branch.project.name}
        </Link>
        <h1 className="text-2xl font-semibold">{branch.name}</h1>
        <p className="text-sm text-muted-foreground">Tâche · {branch.project.name}</p>
      </div>

      {/* Budget */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Budget</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Heures allouées</span>
            <span className="font-mono font-medium">{branch.allocated_hours ?? 0}h</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Consommé</span>
            <span className="font-mono font-medium">{formatSeconds(logged_seconds)}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Restant</span>
            <span className="font-mono font-medium">{formatSeconds(remaining_seconds)}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full transition-all ${consumed_pct > 100 ? 'bg-destructive' : 'bg-primary'}`}
              style={{ width: `${Math.min(consumed_pct, 100)}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">{consumed_pct}% consommé</p>
        </CardContent>
      </Card>

      {/* Membres assignés */}
      {branch.branch_assignments.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Membres assignés</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-1 text-sm">
              {branch.branch_assignments.map((a) => {
                const name = [a.profiles?.first_name, a.profiles?.last_name].filter(Boolean).join(' ') || a.profiles?.full_name || a.user_id
                return <li key={a.user_id}>{name}</li>
              })}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Modifier */}
      {canEdit && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Modifier la tâche</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={updateBranchAction} className="flex flex-col gap-3">
              <input type="hidden" name="branch_id" value={tacheId} />
              <input type="hidden" name="project_slug" value={projectSlug} />
              <label className="grid gap-1 text-xs text-muted-foreground">
                Nom
                <Input name="name" defaultValue={branch.name} required />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Heures allouées
                <Input name="allocated_hours" type="number" min="0" step="0.5" defaultValue={branch.allocated_hours ?? 0} required />
              </label>
              <Button type="submit">Enregistrer</Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Historique */}
      {branchHistory.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">Historique</h2>
          <div className="rounded-lg border">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/30">
                <tr>
                  <th className="px-4 py-2 text-left font-medium text-muted-foreground">Date</th>
                  <th className="px-4 py-2 text-left font-medium text-muted-foreground">Membre</th>
                  <th className="px-4 py-2 text-right font-medium text-muted-foreground">Durée</th>
                </tr>
              </thead>
              <tbody>
                {branchHistory.map((session) => (
                  <tr key={session.started_at + session.user.id} className="border-b last:border-0">
                    <td className="px-4 py-2 text-muted-foreground">
                      {new Date(session.started_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </td>
                    <td className="px-4 py-2">{session.user.full_name ?? session.user.email ?? '—'}</td>
                    <td className="px-4 py-2 text-right font-mono">{formatSeconds(session.total_seconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Supprimer */}
      {canEdit && (
        <Card className="border-destructive/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-destructive">Zone dangereuse</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-sm text-muted-foreground">
              La suppression est définitive et supprime aussi tout l'historique de temps lié à cette tâche.
            </p>
            <form action={deleteBranchAction}>
              <input type="hidden" name="branch_id" value={tacheId} />
              <input type="hidden" name="project_slug" value={projectSlug} />
              <Button type="submit" variant="destructive" size="sm">Supprimer la tâche</Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
