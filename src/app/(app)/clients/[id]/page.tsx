import Link from 'next/link'
import type { BranchFile } from '@/lib/files'
import { ProjectClientBar } from '@/components/project-client-bar'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params
  const supabase = await createServerClient()
  const { data } = await supabase.from('projects').select('name').eq('slug', id).single()
  return { title: data?.name ?? 'Client' }
}
import { getProjectWithStats } from '@/lib/queries'
import { getProjectMembers, getAvailableProjectMembers } from '@/lib/project-members'
import { getCalendarEntries } from '@/lib/calendar'
import { ActivityCalendar } from '@/components/activity-calendar'
import { computeProjectStats } from '@/lib/budget'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { BudgetOverviewCard } from '@/components/budget-overview'
import { BranchCard } from '@/components/branch-card'
import type { InlineComment } from '@/components/branch-comments-inline'
import type { BranchNote } from '@/components/branch-notes'
import { ProjectMembersManager } from '@/components/project-members-manager'
import { DeleteProjectButton } from '@/components/delete-project-button'
import { EditProjectButton } from '@/components/edit-project-button'
import { CompleteProjectButton } from '@/components/complete-project-button'
import { ReactivateProjectButton } from '@/components/reactivate-project-button'
import { ExportProjectPdfButton } from '@/components/export-project-pdf-button'
import type { PdfBranch, PdfEntry } from '@/lib/project-pdf'
import { ProjectBudgetCard } from '@/components/project-budget-card'
import { ColorPalette } from '@/components/color-palette'
import { createBranchFormAction, assignUserFormAction } from './actions'
import { formatSeconds } from '@/lib/utils'

interface ProjectDetailPageProps {
  params: Promise<{ id: string }>
  searchParams?: Promise<{ projets?: string }>
}

export default async function ProjectDetailPage({ params, searchParams }: ProjectDetailPageProps) {
  const { id: slug } = await params
  const projetsFilter = (await searchParams)?.projets === 'termines' ? 'termines' : 'en-cours'
  const supabase = await createServerClient()

  const projectWithStats = await getProjectWithStats(supabase, slug)
  if (!projectWithStats) notFound()

  const { data: { user } } = await supabase.auth.getUser()
  const canManageMembers = user?.id === projectWithStats.created_by

  const rangeStart = new Date()
  rangeStart.setDate(rangeStart.getDate() - 90)
  rangeStart.setHours(0, 0, 0, 0)
  const rangeEnd = new Date()
  rangeEnd.setDate(rangeEnd.getDate() + 90)
  rangeEnd.setHours(23, 59, 59, 999)

  const [projectMembers, availableMembers, calendarEntries] = await Promise.all([
    getProjectMembers(supabase, projectWithStats.id),
    canManageMembers
      ? getAvailableProjectMembers(supabase, projectWithStats.id)
      : Promise.resolve([]),
    getCalendarEntries(supabase, rangeStart, rangeEnd, { projectId: projectWithStats.id }),
  ])

  // Taux horaire personnel depuis les préférences
  const { data: prefsData } = await supabase.rpc('get_preferences')
  const tauxHoraire: number | null = (prefsData as Record<string, unknown>)?.taux_horaire as number | null ?? null

  const { branches, ...project } = projectWithStats

  // Commentaires de tous les projets, affichés directement sur les cartes
  const untypedDb = supabase as unknown as { from: (t: string) => any } // eslint-disable-line @typescript-eslint/no-explicit-any
  const { data: cRows } = branches.length
    ? await untypedDb.from('branch_comments').select('id, branch_id, user_id, body, created_at, parent_id, edited_at, resolved_at, resolved_by').in('branch_id', branches.map((b) => b.id)).order('created_at')
    : { data: [] }
  const commentRows = (cRows ?? []) as { id: string; branch_id: string; user_id: string; body: string; created_at: string; parent_id: string | null; edited_at: string | null; resolved_at: string | null; resolved_by: string | null }[]
  const { data: fRows } = branches.length
    ? await untypedDb.from('branch_files').select('id, branch_id, name, path, size, mime, uploaded_by, created_at').in('branch_id', branches.map((b) => b.id)).order('created_at', { ascending: false })
    : { data: [] }
  const fileRows = (fRows ?? []) as BranchFile[]
  const { data: nRows } = branches.length
    ? await untypedDb.from('branch_notes').select('id, branch_id, user_id, body, created_at, edited_at').in('branch_id', branches.map((b) => b.id)).order('created_at')
    : { data: [] }
  const noteRows = (nRows ?? []) as { id: string; branch_id: string; user_id: string; body: string; created_at: string; edited_at: string | null }[]
  const cAuthorIds = [...new Set([...noteRows.map((n) => n.user_id), ...commentRows.flatMap((c) => [c.user_id, c.resolved_by]), ...fileRows.map((f) => f.uploaded_by)].filter((x): x is string => !!x))]
  const { data: cAuthors } = cAuthorIds.length
    ? await untypedDb.from('profiles').select('id, first_name, last_name, full_name, email, color').in('id', cAuthorIds)
    : { data: [] }
  const authorMap = new Map<string, { name: string; color: string | null }>(((cAuthors ?? []) as { id: string; first_name: string | null; last_name: string | null; full_name: string | null; email: string | null; color: string | null }[])
    .map((p) => [p.id, { name: [p.first_name].filter(Boolean).join(' ') || p.full_name || p.email || 'Membre', color: p.color }]))
  const commentsByBranch = new Map<string, InlineComment[]>()
  for (const c of commentRows) {
    const a = authorMap.get(c.user_id)
    const list = commentsByBranch.get(c.branch_id) ?? []
    list.push({ id: c.id, user_id: c.user_id, body: c.body, created_at: c.created_at, parent_id: c.parent_id, edited_at: c.edited_at, resolved_at: c.resolved_at, resolved_by_name: c.resolved_by ? authorMap.get(c.resolved_by)?.name ?? 'Membre' : null, author: a?.name ?? 'Membre', color: a?.color ?? null })
    commentsByBranch.set(c.branch_id, list)
  }
  const notesByBranch = new Map<string, BranchNote[]>()
  for (const { branch_id, ...n } of noteRows) {
    const a = authorMap.get(n.user_id)
    notesByBranch.set(branch_id, [...(notesByBranch.get(branch_id) ?? []), { ...n, author: a?.name ?? 'Membre', color: a?.color ?? null }])
  }
  const filesByBranch = new Map<string, BranchFile[]>()
  for (const f of fileRows) filesByBranch.set(f.branch_id, [...(filesByBranch.get(f.branch_id) ?? []), f])
  const authorNames = Object.fromEntries([...authorMap].map(([id, a]) => [id, a.name]))
  const projectStats = computeProjectStats(
    branches.map((b) => ({
      allocated_hours: b.allocated_hours,
      logged_seconds: b.logged_seconds,
    })),
  )

  // Données du récapitulatif PDF (clients terminés uniquement)
  let pdfBranches: PdfBranch[] = []
  let pdfEntries: PdfEntry[] = []
  if (project.status === 'completed') {
    const personName = (p: { first_name?: string | null; last_name?: string | null; full_name?: string | null; email?: string | null } | null) =>
      [p?.first_name].filter(Boolean).join(' ') || p?.full_name || p?.email || 'Utilisateur'
    pdfBranches = branches.map((b) => ({
      id: b.id,
      name: b.name,
      allocated_hours: b.allocated_hours,
      logged_seconds: b.logged_seconds,
      budget_ht: b.budget_ht ?? null,
      color: b.color ?? null,
      assignees: b.branch_assignments.map((a) => personName(a.profiles)),
    }))
    const { data: entryRows } = await supabase
      .from('time_entries')
      .select('branch_id, user_id, started_at, ended_at, duration_seconds, note, profiles(first_name, last_name, full_name, email)')
      .in('branch_id', branches.map((b) => b.id))
      .not('ended_at', 'is', null)
      .order('started_at', { ascending: true })
    type EntryRow = {
      branch_id: string
      user_id: string | null
      started_at: string
      ended_at: string | null
      duration_seconds: number | null
      note: string | null
      profiles: { first_name: string | null; last_name: string | null; full_name: string | null; email: string | null } | null
    }
    pdfEntries = ((entryRows ?? []) as unknown as EntryRow[]).map((e) => ({
      branch_id: e.branch_id,
      user_id: e.user_id,
      user_name: personName(e.profiles),
      started_at: e.started_at,
      note: e.note,
      duration_seconds: e.duration_seconds && e.duration_seconds > 0
        ? e.duration_seconds
        : e.ended_at ? Math.max(0, Math.floor((new Date(e.ended_at).getTime() - new Date(e.started_at).getTime()) / 1000)) : 0,
    }))
  }

  // Budget global = somme des budgets de chaque projet
  const totalBranchBudgetHt = branches.reduce((sum, b) => sum + (b.budget_ht ?? 0), 0) || null

  return (
    <div className="space-y-8">
      {branches.length === 0 && (
        <div className="rounded-lg border border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-800 dark:border-yellow-800 dark:bg-yellow-950 dark:text-yellow-200">
          Ce client n&apos;a pas encore de projet. Créez-en un ci-dessous pour commencer à suivre le temps.
        </div>
      )}
      {project.status === 'completed' && (
        <div className="rounded-lg border border-green-200 bg-green-50 px-5 py-4 dark:border-green-800 dark:bg-green-950">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="font-semibold text-green-800 dark:text-green-200">
                ✓ Client terminé
                {project.completed_at && (
                  <span className="ml-2 text-sm font-normal text-green-700 dark:text-green-300">
                    le {new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(project.completed_at))}
                  </span>
                )}
              </p>
            </div>
            <div className="flex gap-6 text-sm">
              <div>
                <p className="text-xs text-green-700 dark:text-green-400">Alloué</p>
                <p className="font-mono font-semibold text-green-900 dark:text-green-100">{formatSeconds(projectStats.total_allocated_seconds)}</p>
              </div>
              <div>
                <p className="text-xs text-green-700 dark:text-green-400">Réel</p>
                <p className="font-mono font-semibold text-green-900 dark:text-green-100">{formatSeconds(projectStats.logged_seconds)}</p>
              </div>
              <div>
                <p className="text-xs text-green-700 dark:text-green-400">Delta</p>
                {(() => {
                  const delta = projectStats.total_allocated_seconds - projectStats.logged_seconds
                  return (
                    <p className={`font-mono font-semibold ${delta >= 0 ? 'text-green-700 dark:text-green-300' : 'text-red-600 dark:text-red-400'}`}>
                      {delta >= 0 ? '+' : '-'}{formatSeconds(Math.abs(delta))}
                    </p>
                  )
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-semibold">{project.name}</h1>
            <p className="text-sm text-muted-foreground">
              {branches.length} {branches.length === 1 ? 'projet' : 'projets'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 sm:flex-none sm:justify-end">
            {canManageMembers && (
              <EditProjectButton
                projectId={project.id}
                projectSlug={project.slug}
                currentName={project.name}
                currentColor={project.color ?? null}
              />
            )}
          {canManageMembers && project.status === 'active' && (
            <CompleteProjectButton
              projectId={project.id}
              projectSlug={project.slug}
              allocatedSeconds={projectStats.total_allocated_seconds}
              loggedSeconds={projectStats.logged_seconds}
            />
          )}
          {project.status === 'completed' && (
            <ExportProjectPdfButton
              project={{ name: project.name, completed_at: project.completed_at ?? null, budget_ht: project.budget_ht ?? null }}
              branches={pdfBranches}
              entries={pdfEntries}
              taux={tauxHoraire}
            />
          )}
          {canManageMembers && project.status === 'completed' && (
            <ReactivateProjectButton projectId={project.id} projectSlug={project.slug} />
          )}
          {canManageMembers && <DeleteProjectButton projectId={project.id} />}
          </div>
        </div>
      </div>

      <ProjectClientBar projectId={project.id} projectSlug={project.slug} />

      {!project.no_budget && <ProjectBudgetCard
        projectId={project.id}
        projectSlug={project.slug}
        budgetHt={totalBranchBudgetHt}
        canEdit={false}
        allocatedSeconds={projectStats.total_allocated_seconds}
        loggedSeconds={projectStats.logged_seconds}
        tauxHorairePerso={tauxHoraire}
      />}

      {!project.no_budget && <BudgetOverviewCard
        total_allocated_seconds={projectStats.total_allocated_seconds}
        logged_seconds={projectStats.logged_seconds}
        consumed_pct={projectStats.consumed_pct}
      />}

      <ProjectMembersManager
        projectId={project.id}
        projectSlug={project.slug}
        creatorId={project.created_by}
        canManage={canManageMembers}
        members={projectMembers}
        availableMembers={availableMembers}
      />

      {branches.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aucun projet pour le moment. Créez-en un ci-dessous.
        </p>
      ) : (
        <section>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <h2 className="text-sm font-medium uppercase tracking-wide text-muted-foreground">Projets</h2>
            <div className="flex gap-1 text-xs">
              {([['en-cours', 'En cours'], ['termines', 'Terminés']] as const).map(([k, label]) => (
                <Link key={k} href={k === 'en-cours' ? `/clients/${project.slug}` : `/clients/${project.slug}?projets=${k}`} scroll={false}
                  className={`rounded-full border px-2.5 py-0.5 ${projetsFilter === k ? 'bg-foreground text-background' : 'text-muted-foreground hover:text-foreground'}`}>
                  {label} ({branches.filter((b) => (b.status === 'completed') === (k === 'termines')).length})
                </Link>
              ))}
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {branches
              .filter((b) => (b.status === 'completed') === (projetsFilter === 'termines'))
              .map((branch) => (
              <BranchCard key={branch.id} branch={branch} projectSlug={project.slug} noBudget={!!project.no_budget} tauxHorairePerso={tauxHoraire} canEdit={canManageMembers} comments={commentsByBranch.get(branch.id) ?? []} notes={notesByBranch.get(branch.id) ?? []} currentUserId={user?.id ?? null} files={filesByBranch.get(branch.id) ?? []} names={authorNames} />
            ))}
          </div>
        </section>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section>
          <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">
            Nouveau projet
          </h2>
          <Card className="h-full">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Créer un projet</CardTitle>
            </CardHeader>
            <CardContent>
              <form action={createBranchFormAction} className="flex flex-col gap-3">
                <input type="hidden" name="project_id" value={projectWithStats.id} />
                <Input name="name" placeholder="Nom du projet" required />
                {!project.no_budget && <><div className="space-y-1"><p className="text-xs text-muted-foreground">Temps alloué (facultatif)</p><div className="flex items-center gap-2"><Input name="allocated_days" type="number" min="0" step="0.5" placeholder="0" className="w-20" /><span className="text-sm text-muted-foreground">j</span><Input name="allocated_hours" type="number" min="0" step="0.25" placeholder="0" className="w-20" /><span className="text-sm text-muted-foreground">h</span><select name="allocation_period" defaultValue="total" className="h-9 rounded-md border bg-background px-2 text-sm"><option value="total">au total</option><option value="monthly">par mois</option></select></div></div>
                <Input name="budget_ht" type="number" min="0" step="0.01" placeholder="Budget HT (€) — optionnel" /></>}
                <select name="assigned_user_id" required defaultValue="" className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm">
                  <option value="" disabled>Sélectionner un membre…</option>
                  {projectMembers.map((p) => {
                    const name = [p.first_name].filter(Boolean).join(' ') || p.full_name || p.email || 'Utilisateur'
                    return <option key={p.id} value={p.id}>{name}</option>
                  })}
                </select>
                <ColorPalette label="Couleur (optionnel)" />
                <Button type="submit">Créer le projet</Button>
              </form>
            </CardContent>
          </Card>
        </section>

        {branches.length > 0 && (
          <section>
            <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-muted-foreground">
              Assigner un membre à un projet
            </h2>
            <Card className="h-full">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Assigner</CardTitle>
              </CardHeader>
              <CardContent>
                {projectMembers.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun membre dans ce client.</p>
                ) : (
                  <form action={assignUserFormAction} className="flex flex-col gap-3">
                    <input type="hidden" name="project_slug" value={project.slug} />
                    <select name="branch_id" required className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm">
                      <option value="">Sélectionner un projet…</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                    <select name="user_id" required className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm">
                      <option value="">Sélectionner un utilisateur…</option>
                      {projectMembers.map((member) => (
                        <option key={member.id} value={member.id}>
                          {[member.first_name].filter(Boolean).join(' ') || member.full_name || member.email || 'Utilisateur sans nom'}
                          {member.email ? ` · ${member.email}` : ''}
                        </option>
                      ))}
                    </select>
                    <Button type="submit">Assigner</Button>
                  </form>
                )}
              </CardContent>
            </Card>
          </section>
        )}
      </div>

      <ActivityCalendar
        entries={calendarEntries}
        currentUserId={user?.id ?? ''}
        allowTeamToggle
      />

    </div>
  )
}
