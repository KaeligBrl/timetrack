import { notFound } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { getBranches } from '@/lib/queries'
import type { Branch } from '@/types/database'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createBranchAction } from './actions'

interface ProjectDetailPageProps {
  params: Promise<{ id: string }>
}

/**
 * Project detail page — server component.
 * Loads the project and its branches. Renders:
 *   - Project name heading
 *   - "Nouvelle branche" form (name + allocated_hours)
 *   - List of branches with assigned members
 * Full budget UI (time entries, burn-down) comes in Task 6.
 */
export default async function ProjectDetailPage({ params }: ProjectDetailPageProps) {
  const { id } = await params
  const supabase = await createServerClient()

  // Load the project row
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id, name, status, created_by, created_at')
    .eq('id', id)
    .single()

  if (projectError || !project) notFound()

  // Load branches with their assignments and assigned member names
  let branches: Branch[] = []
  try {
    branches = await getBranches(supabase, id)
  } catch {
    // Show empty state on error — the user is authenticated (middleware checked).
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{project.name}</h1>
          <p className="text-sm text-muted-foreground">
            {branches.length} {branches.length === 1 ? 'branche' : 'branches'}
          </p>
        </div>
      </div>

      {/* New branch form */}
      <section>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground uppercase tracking-wide">
          Nouvelle branche
        </h2>
        <form action={createBranchAction} className="flex flex-col gap-3 max-w-md">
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
      </section>

      {/* Branch list */}
      {branches.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Aucune branche. Créez-en une ci-dessus.
        </p>
      ) : (
        <section>
          <h2 className="mb-3 text-sm font-medium text-muted-foreground uppercase tracking-wide">
            Branches
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {branches.map((branch) => (
              <BranchCard key={branch.id} branch={branch} />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function BranchCard({ branch }: { branch: Branch }) {
  // The branch row may carry an extra `branch_assignments` field from the join;
  // we access it safely via a cast so the strict-typed Branch interface is not widened.
  const withAssignments = branch as Branch & {
    branch_assignments?: Array<{ user_id: string; profiles?: { full_name: string | null } | null }>
  }
  const assignments = withAssignments.branch_assignments ?? []

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{branch.name}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-sm text-muted-foreground">
          {branch.allocated_hours} h allouées
        </p>
        {assignments.length > 0 ? (
          <ul className="text-sm space-y-1">
            {assignments.map((a) => (
              <li key={a.user_id} className="text-muted-foreground">
                {a.profiles?.full_name ?? a.user_id}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">Aucun membre assigné</p>
        )}
      </CardContent>
    </Card>
  )
}
