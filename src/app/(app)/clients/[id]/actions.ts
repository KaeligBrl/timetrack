'use server'
import { daysHoursToHours } from '@/lib/days'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { createBranch, assignUserToBranch, addProjectMember, removeProjectMember } from '@/lib/queries'

/**
 * Server action: creates a new branch for the project.
 * Expects FormData with: project_id, name, allocated_hours.
 */
export async function createBranchAction(formData: FormData): Promise<{ error?: string }> {
  const project_id = formData.get('project_id') as string
  const name = formData.get('name') as string
  const allocated_hours = daysHoursToHours(formData.get('allocated_days') as string | null, formData.get('allocated_hours') as string | null)
  const budgetRaw = (formData.get('budget_ht') as string | null)?.trim()
  const budget_ht = budgetRaw && budgetRaw !== '' ? parseFloat(budgetRaw) : null

  if (!project_id || !name || isNaN(allocated_hours)) {
    return { error: 'Données manquantes ou invalides' }
  }

  try {
    const supabase = await createServerClient()
    await createBranch(supabase, project_id, name, allocated_hours, null, budget_ht)
    revalidatePath('/clients/[id]', 'page')
    return {}
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erreur inattendue' }
  }
}

export async function createBranchFormAction(formData: FormData): Promise<void> {
  const project_id = formData.get('project_id') as string
  const name = formData.get('name') as string
  const allocated_hours = daysHoursToHours(formData.get('allocated_days') as string | null, formData.get('allocated_hours') as string | null)
  const assigned_user_id = (formData.get('assigned_user_id') as string | null)?.trim() || null
  const color = (formData.get('color') as string | null)?.trim() || null
  const budgetRaw = (formData.get('budget_ht') as string | null)?.trim()
  const budget_ht = budgetRaw && budgetRaw !== '' ? parseFloat(budgetRaw) : null
  const period = formData.get('allocation_period') === 'monthly' ? 'monthly' : 'total'

  if (!project_id || !name || isNaN(allocated_hours)) return

  const supabase = await createServerClient()
  const branch = await createBranch(supabase, project_id, name, allocated_hours, color, budget_ht, period)

  if (assigned_user_id && branch?.id) {
    await assignUserToBranch(supabase, branch.id, assigned_user_id)
  }

  revalidatePath('/clients/[id]', 'page')
}

export async function updateBranchBudgetAction(formData: FormData): Promise<void> {
  const branch_id = (formData.get('branch_id') as string | null)?.trim()
  const project_slug = (formData.get('project_slug') as string | null)?.trim()
  const budgetRaw = (formData.get('budget_ht') as string | null)?.trim()
  if (!branch_id) return

  const budget_ht = budgetRaw && budgetRaw !== '' ? parseFloat(budgetRaw) : null
  const supabase = await createServerClient()
  await supabase.rpc('update_branch_budget', { p_branch_id: branch_id, p_budget_ht: budget_ht })
  if (project_slug) revalidatePath(`/clients/${project_slug}`)
  else revalidatePath('/clients/[id]', 'page')
}

/**
 * Adds an existing Sheb’app user to the current project.
 * Supabase RLS ensures that only the project creator can perform this action.
 */
export async function addProjectMemberAction(formData: FormData): Promise<void> {
  const project_id = (formData.get('project_id') as string | null)?.trim()
  const user_id = (formData.get('user_id') as string | null)?.trim()
  const project_slug = (formData.get('project_slug') as string | null)?.trim()

  if (!project_id || !user_id || !project_slug) throw new Error('Données manquantes.')

  const supabase = await createServerClient()
  await addProjectMember(supabase, project_id, user_id)
  revalidatePath(`/clients/${project_slug}`)
  revalidatePath('/dashboard')
}

/**
 * Removes a member from the current project.
 * The project creator cannot be removed from their own project.
 */
export async function removeProjectMemberAction(formData: FormData): Promise<void> {
  const project_id = (formData.get('project_id') as string | null)?.trim()
  const user_id = (formData.get('user_id') as string | null)?.trim()
  const project_slug = (formData.get('project_slug') as string | null)?.trim()

  if (!project_id || !user_id || !project_slug) throw new Error('Données manquantes.')

  const supabase = await createServerClient()
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('created_by')
    .eq('id', project_id)
    .single()
  if (projectError || !project) throw new Error('Client introuvable.')
  if (project.created_by === user_id) throw new Error('Le créateur du client ne peut pas être retiré.')

  await removeProjectMember(supabase, project_id, user_id)
  revalidatePath(`/clients/${project_slug}`)
  revalidatePath('/dashboard')
}

/**
 * Assigns a project member to a branch.
 */
export async function assignUserFormAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const user_id = formData.get('user_id') as string

  if (!branch_id || !user_id) return

  const supabase = await createServerClient()
  await assignUserToBranch(supabase, branch_id, user_id)
  revalidatePath('/clients/[id]', 'page')
}

export async function completeProjectAction(formData: FormData): Promise<void> {
  const project_id = (formData.get('project_id') as string | null)?.trim()
  const project_slug = (formData.get('project_slug') as string | null)?.trim()
  if (!project_id || !project_slug) return

  const supabase = await createServerClient()
  await supabase.rpc('complete_project', { p_project_id: project_id })
  revalidatePath(`/clients/${project_slug}`)
  revalidatePath('/dashboard')
}

export async function updateProjectBudgetAction(formData: FormData): Promise<void> {
  const project_id = (formData.get('project_id') as string | null)?.trim()
  const project_slug = (formData.get('project_slug') as string | null)?.trim()
  const budgetRaw = (formData.get('budget_ht') as string | null)?.trim()
  if (!project_id || !project_slug) return

  const budget_ht = budgetRaw && budgetRaw !== '' ? parseFloat(budgetRaw) : null
  const supabase = await createServerClient()
  await supabase.rpc('update_project_budget', { p_project_id: project_id, p_budget_ht: budget_ht ?? 0 })
  revalidatePath(`/clients/${project_slug}`)
}

export async function reactivateProjectAction(formData: FormData): Promise<void> {
  const project_id = (formData.get('project_id') as string | null)?.trim()
  const project_slug = (formData.get('project_slug') as string | null)?.trim()
  if (!project_id || !project_slug) return

  const supabase = await createServerClient()
  await supabase.rpc('reactivate_project', { p_project_id: project_id })
  revalidatePath(`/clients/${project_slug}`)
  revalidatePath('/dashboard')
}

export async function updateProjectAction(formData: FormData): Promise<void> {
  const project_id = formData.get('project_id') as string
  const slug = formData.get('slug') as string
  const name = (formData.get('name') as string).trim()
  const color = formData.get('color') as string | null

  const supabase = await createServerClient()
  await supabase
    .from('projects')
    .update({ name, color: color || null })
    .eq('id', project_id)

  revalidatePath(`/clients/${slug}`)
  redirect(`/clients/${slug}`)
}

export async function completeBranchAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const project_slug = formData.get('project_slug') as string
  if (!branch_id) return
  const supabase = await createServerClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc('set_branch_status', { p_branch_id: branch_id, p_status: 'completed' })
  if (error) throw new Error(error.message)
  if (project_slug) revalidatePath(`/clients/${project_slug}`)
  else revalidatePath('/clients/[id]', 'page')
}

export async function reactivateBranchAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const project_slug = formData.get('project_slug') as string
  if (!branch_id) return
  const supabase = await createServerClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc('set_branch_status', { p_branch_id: branch_id, p_status: 'active' })
  if (error) throw new Error(error.message)
  if (project_slug) revalidatePath(`/clients/${project_slug}`)
  else revalidatePath('/clients/[id]', 'page')
}

export async function addManualTimeToBranchAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const project_slug = formData.get('project_slug') as string
  const hours = parseFloat((formData.get('hours') as string) || '0')
  const minutes = parseFloat((formData.get('minutes') as string) || '0')
  const date = formData.get('date') as string
  const totalSeconds = Math.round(hours * 3600 + minutes * 60)
  if (!branch_id || totalSeconds <= 0) return
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  const baseDate = date ? new Date(date) : new Date()
  baseDate.setHours(9, 0, 0, 0)
  const ended = new Date(baseDate.getTime() + totalSeconds * 1000)
  await supabase.from('time_entries').insert({ branch_id, user_id: user.id, started_at: baseDate.toISOString(), ended_at: ended.toISOString(), duration_seconds: Math.round(totalSeconds) })
  if (project_slug) revalidatePath(`/clients/${project_slug}`)
  else revalidatePath('/clients/[id]', 'page')
}

export async function deleteProjectAction(formData: FormData): Promise<void> {
  const project_id = (formData.get('project_id') as string | null)?.trim()
  if (!project_id) return

  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  await supabase.from('projects').delete().eq('id', project_id).eq('created_by', user.id)
  revalidatePath('/dashboard')
  redirect('/dashboard')
}

type AnyRpc2 = (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>

export async function setProjectClientInfoAction(formData: FormData): Promise<void> {
  const project_id = formData.get('project_id') as string
  const project_slug = formData.get('project_slug') as string
  if (!project_id) return
  const str = (k: string) => ((formData.get(k) as string) ?? '').trim()
  const tjmRaw = str('tjm').replace(',', '.')
  const tjm = tjmRaw ? parseFloat(tjmRaw) : null
  const supabase = await createServerClient()
  await (supabase.rpc as unknown as AnyRpc2).call(supabase, 'set_project_client_info', {
    p_project_id: project_id, p_tjm: tjm != null && Number.isFinite(tjm) ? tjm : null,
    p_contact_name: str('contact_name'), p_contact_email: str('contact_email'), p_contact_phone: str('contact_phone'), p_notes: str('client_notes'),
  })
  revalidatePath(`/clients/${project_slug}`)
}

export async function setProjectShareAction(formData: FormData): Promise<void> {
  const project_id = formData.get('project_id') as string
  const project_slug = formData.get('project_slug') as string
  const enable = formData.get('enable') === '1'
  if (!project_id) return
  const supabase = await createServerClient()
  await (supabase.rpc as unknown as AnyRpc2).call(supabase, 'set_project_share', { p_project_id: project_id, p_enable: enable })
  revalidatePath(`/clients/${project_slug}`)
}

export type BranchHistoryEntry = { id: string; user_id: string; user_name: string; started_at: string; ended_at: string }

/** Historique des sessions terminées d'un projet (100 dernières). */
export async function getBranchHistoryAction(branchId: string): Promise<{ entries: BranchHistoryEntry[]; me: string | null }> {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { entries: [], me: null }
  const { data } = await supabase
    .from('time_entries')
    .select('id, user_id, started_at, ended_at, profiles(first_name, full_name, email)')
    .eq('branch_id', branchId)
    .not('ended_at', 'is', null)
    .order('started_at', { ascending: false })
    .limit(100)
  const entries = (data ?? []).map((e) => {
    const p = (Array.isArray(e.profiles) ? e.profiles[0] : e.profiles) as { first_name?: string | null; full_name?: string | null; email?: string | null } | null
    return {
      id: e.id as string, user_id: e.user_id as string,
      user_name: p?.first_name || p?.full_name?.split(' ')[0] || p?.email || 'Membre',
      started_at: e.started_at as string, ended_at: e.ended_at as string,
    }
  })
  return { entries, me: user.id }
}

/** Accompagnement : période en mois (null = projet ponctuel) et date de fin. */
export async function setRenewalAction(branchId: string, projectSlug: string, months: number | null, due: string | null): Promise<{ error?: string }> {
  return renewalRpc(projectSlug, 'set_branch_renewal', { p_branch_id: branchId, p_months: months, p_due_date: due })
}

/** Crée le rendez-vous de bilan avec les personnes assignées. */
export async function scheduleReviewAction(branchId: string, projectSlug: string, date: string): Promise<{ error?: string }> {
  return renewalRpc(projectSlug, 'schedule_branch_review', { p_branch_id: branchId, p_date: date })
}

async function renewalRpc(projectSlug: string, fn: string, args: Record<string, unknown>): Promise<{ error?: string }> {
  const supabase = await createServerClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc(fn, args)
  if (error) return { error: error.message }
  revalidatePath(`/clients/${projectSlug}`)
  return {}
}
