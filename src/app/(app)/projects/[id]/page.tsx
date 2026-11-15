import { notFound } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { getProjectWithStats, getHistory } from '@/lib/queries'
import { computeProjectStats } from '@/lib/budget'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { BudgetOverviewCard } from '@/components/budget-overview'
import { BranchCard } from '@/components/branch-card'
import { HistoryTable } from '@/components/history-table'
import { createBranchFormAction, assignUserFormAction } from './actions'

interface ProjectDetailPageProps {
  params: Promise<{ id: string }>
}

/**
 * Project detail page — server component.
 * Loads the project with full budget stats via `getProjectWithStats`.
 * Renders:
 *   - Project name heading
 *   - Budget overview card (aggregate stats)
 *   - Branch cards (each with live timer when active)
 *   - "Nouvelle branche" form
 *   - History placeholder (implemented in Task 7)
 */
export default async function ProjectDetailPage({ params }: ProjectDetailPageProps) {
  const { id } = await params
  const supabase = await createServerClient()

  const [projectWithStats, historySessions] = await Promise.all([
    getProjectWithStats(supabase, id),
    getHistory(supabase, id),
  ])

  if (!projectWithStats) notFound()

  const { branches, ...project } = projectWithStats

  const projectStats = computeProjectStats(
    branches.map((b) => ({
      allocated_hours: b.allocated_hours,
      logged_seconds: b.logged_seconds,
    })),
  )

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold">{project.name}</h1>
        <p className="text-sm text-muted-foreground">
          {branches.length} {branches.length === 1 ? 'branche' : 'branches'}
        </p>
      </div>

      {/* Budget overview */}
      <BudgetOverviewCard
        total_allocated_seconds={projectStats.total_allocated_seconds}
        logged_seconds={projectStats.logged_seconds}
        consumed_pct={projectStats.consumed_pct}
      />

      {/* Branch cards */}
      {branches.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aucune branche. Créez-en une ci-dessous.
        </p>
      ) : (
        <section>
          <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">
            Branches
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {branches.map((branch) => (
              <BranchCard key={branch.id} branch={branch} />
            ))}
          </div>
        </section>
      )}

      {/* Assign user to branch */}
      {branches.length > 0 && (
        <section>
          <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">
            Assigner un utilisateur à une branche
          </h2>
          <Card className="max-w-md">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Assigner</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={assignUserFormAction} className="flex flex-col gap-3">
                <select name="branch_id" required className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm">
                  <option value="">Sélectionner une branche…</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
                <Input
                  name="user_id"
                  placeholder="UUID de l'utilisateur"
                  required
                />
                <Button type="submit">Assigner</Button>
              </form>
            </CardContent>
          </Card>
        </section>
      )}

      {/* New branch form */}
      <section>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Nouvelle branche
        </h2>
        <Card className="max-w-md">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Créer une branche</CardTitle>
          </CardHeader>
          <CardContent>
            <form action={createBranchFormAction} className="flex flex-col gap-3">
              <input type="hidden" name="project_id" value={id} />
              <Input
                name="name"
                placeholder="Nom de la branche"
                required
              />
              <Input
                name="allocated_hours"
                type="number"
                min="0"
                step="0.5"
                placeholder="Heures allouées"
                required
              />
              <Button type="submit">Créer la branche</Button>
            </form>
          </CardContent>
        </Card>
      </section>

      {/* History */}
      <section>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">
          Historique
        </h2>
        <HistoryTable sessions={historySessions} />
      </section>
    </div>
  )
}
