'use server'

import { dayRange, freeSlotStart } from '@/lib/free-slot'
import { daysHoursToHours } from '@/lib/days'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase/server'
import { updateBranch, deleteBranch, assignUserToBranch } from '@/lib/queries'

export async function updateBranchColorAction(branchId: string, color: string | null): Promise<void> {
  const supabase = await createServerClient()
  const { error } = await supabase
    .from('branches')
    .update({ color: color || null })
    .eq('id', branchId)
  if (error) throw new Error(error.message)
  revalidatePath('/clients/[id]', 'layout')
}

export async function deleteTimeEntryAction(formData: FormData): Promise<void> {
  const entry_id = formData.get('entry_id') as string
  const project_slug = formData.get('project_slug') as string
  const tache_id = formData.get('tache_id') as string
  if (!entry_id) return

  const supabase = await createServerClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return

  await supabase
    .from('time_entries')
    .delete()
    .eq('id', entry_id)
    .eq('user_id', user.id)

  revalidatePath(`/clients/${project_slug}/projets/${tache_id}`)
  revalidatePath(`/clients/${project_slug}`)
}

export async function updateBranchAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const project_slug = formData.get('project_slug') as string
  const name = (formData.get('name') as string)?.trim()
  const allocated_hours = daysHoursToHours(formData.get('allocated_days') as string | null, formData.get('allocated_hours') as string | null)
  const color = (formData.get('color') as string | null)?.trim() || null

  if (!branch_id || !name || isNaN(allocated_hours) || allocated_hours < 0) return

  const supabase = await createServerClient()
  await updateBranch(supabase, branch_id, name, allocated_hours, color, formData.get('allocation_period') === 'monthly' ? 'monthly' : 'total')
  revalidatePath(`/clients/${project_slug}`)
  revalidatePath(`/clients/${project_slug}/projets/${branch_id}`)
}

export async function assignToBranchAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const user_id = formData.get('user_id') as string
  const project_slug = formData.get('project_slug') as string
  const tache_id = formData.get('tache_id') as string
  if (!branch_id || !user_id) return
  const supabase = await createServerClient()
  await assignUserToBranch(supabase, branch_id, user_id)
  revalidatePath(`/clients/${project_slug}/projets/${tache_id}`)
  revalidatePath(`/clients/${project_slug}`)
}

export async function addManualTimeAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const project_slug = formData.get('project_slug') as string
  const tache_id = formData.get('tache_id') as string
  const hours = parseFloat((formData.get('hours') as string) || '0')
  const minutes = parseFloat((formData.get('minutes') as string) || '0')
  const date = formData.get('date') as string

  const totalSeconds = Math.round(hours * 3600 + minutes * 60)
  if (!branch_id || totalSeconds <= 0) return

  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return

  const baseDate = date ? new Date(date) : new Date()
  const { from, to } = dayRange(baseDate)
  const { data: busy } = await supabase.from('time_entries').select('started_at, ended_at').eq('is_ai', false).eq('user_id', user.id).lt('started_at', to).or(`ended_at.is.null,ended_at.gt.${from}`)
  const start = freeSlotStart(baseDate, totalSeconds, busy ?? [])
  const ended = new Date(start.getTime() + totalSeconds * 1000)

  await supabase.from('time_entries').insert({
    branch_id,
    user_id: user.id,
    started_at: start.toISOString(),
    ended_at: ended.toISOString(),
    duration_seconds: totalSeconds,
  })

  revalidatePath(`/clients/${project_slug}/projets/${tache_id}`)
  revalidatePath(`/clients/${project_slug}`)
}

export async function completeBranchAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const project_slug = formData.get('project_slug') as string
  const tache_id = formData.get('tache_id') as string
  if (!branch_id) return
  const supabase = await createServerClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc('set_branch_status', { p_branch_id: branch_id, p_status: 'completed' })
  if (error) throw new Error(error.message)
  revalidatePath(`/clients/${project_slug}/projets/${tache_id}`)
  revalidatePath(`/clients/${project_slug}`)
}

export async function reactivateBranchAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const project_slug = formData.get('project_slug') as string
  const tache_id = formData.get('tache_id') as string
  if (!branch_id) return
  const supabase = await createServerClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc('set_branch_status', { p_branch_id: branch_id, p_status: 'active' })
  if (error) throw new Error(error.message)
  revalidatePath(`/clients/${project_slug}/projets/${tache_id}`)
  revalidatePath(`/clients/${project_slug}`)
}

export async function deleteBranchAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const project_slug = formData.get('project_slug') as string

  if (!branch_id || !project_slug) return

  const supabase = await createServerClient()
  await deleteBranch(supabase, branch_id)
  revalidatePath(`/clients/${project_slug}`)
  redirect(`/clients/${project_slug}`)
}

type AnyRpc = (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null }>

export async function setDueDateAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const project_slug = formData.get('project_slug') as string
  const due = ((formData.get('due_date') as string) || '').trim() || null
  if (!branch_id) return
  const supabase = await createServerClient()
  await (supabase.rpc as unknown as AnyRpc).call(supabase, 'set_branch_due_date', { p_branch_id: branch_id, p_due_date: due })
  revalidatePath(`/clients/${project_slug}`)
  revalidatePath(`/clients/${project_slug}/projets/${branch_id}`)
  revalidatePath('/dashboard')
}

export async function setEntryNoteAction(formData: FormData): Promise<void> {
  const entry_id = formData.get('entry_id') as string
  const project_slug = formData.get('project_slug') as string
  const tache_id = formData.get('tache_id') as string
  const note = (formData.get('note') as string) ?? ''
  if (!entry_id) return
  const supabase = await createServerClient()
  await (supabase.rpc as unknown as AnyRpc).call(supabase, 'set_entry_note', { p_entry_id: entry_id, p_note: note })
  revalidatePath(`/clients/${project_slug}/projets/${tache_id}`)
}

export async function addCommentAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const project_slug = formData.get('project_slug') as string
  const body = ((formData.get('body') as string) || '').trim()
  if (!branch_id || !body) return
  const supabase = await createServerClient()
  const from = supabase.from as unknown as (t: string) => { insert: (v: Record<string, unknown>) => Promise<unknown> }
  const parent_id = (formData.get('parent_id') as string | null) || null
  const mentions = ((formData.get('mentions') as string | null) || '').split(',').filter(Boolean)
  await from.call(supabase, 'branch_comments').insert({ branch_id, body, mentions, ...(parent_id ? { parent_id } : {}) })
  revalidatePath(`/clients/${project_slug}/projets/${branch_id}`)
  revalidatePath(`/clients/${project_slug}`)
}

export async function deleteCommentAction(formData: FormData): Promise<void> {
  const id = formData.get('comment_id') as string
  const project_slug = formData.get('project_slug') as string
  const tache_id = formData.get('tache_id') as string
  if (!id) return
  const supabase = await createServerClient()
  const from = supabase.from as unknown as (t: string) => { delete: () => { eq: (c: string, v: string) => Promise<unknown> } }
  await from.call(supabase, 'branch_comments').delete().eq('id', id)
  revalidatePath(`/clients/${project_slug}/projets/${tache_id}`)
  revalidatePath(`/clients/${project_slug}`)
}

export async function updateCommentAction(formData: FormData): Promise<void> {
  const id = formData.get('comment_id') as string
  const project_slug = formData.get('project_slug') as string
  const tache_id = formData.get('tache_id') as string
  const body = ((formData.get('body') as string) || '').trim()
  if (!id || !body) return
  const supabase = await createServerClient()
  const from = supabase.from as unknown as (t: string) => { update: (v: Record<string, unknown>) => { eq: (c: string, v: string) => Promise<unknown> } }
  const mentions = ((formData.get('mentions') as string | null) || '').split(',').filter(Boolean)
  await from.call(supabase, 'branch_comments').update({ body, mentions, edited_at: new Date().toISOString() }).eq('id', id)
  revalidatePath(`/clients/${project_slug}/projets/${tache_id}`)
  revalidatePath(`/clients/${project_slug}`)
}

export async function resolveCommentAction(formData: FormData): Promise<void> {
  const id = formData.get('comment_id') as string
  const project_slug = formData.get('project_slug') as string
  const tache_id = formData.get('tache_id') as string
  if (!id) return
  const supabase = await createServerClient()
  const rpc = supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<unknown>
  await rpc.call(supabase, 'set_comment_resolved', { p_comment_id: id, p_resolved: formData.get('resolved') === '1' })
  revalidatePath(`/clients/${project_slug}/projets/${tache_id}`)
  revalidatePath(`/clients/${project_slug}`)
}

// ── Fichiers du projet ─────────────────────────────────────────────────────
/** Enregistre un fichier déjà envoyé dans le stockage « project-files ». */
export async function addBranchFileAction(input: { branch_id: string; name: string; path: string; size: number; mime: string | null }): Promise<{ error?: string }> {
  const supabase = await createServerClient()
  if (!input.path.startsWith(input.branch_id + '/')) return { error: 'Chemin invalide' }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).from('branch_files').insert(input)
  revalidatePath('/clients', 'layout')
  return error ? { error: error.message } : {}
}

export async function deleteBranchFileAction(id: string): Promise<{ error?: string }> {
  const supabase = await createServerClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = supabase as any
  const { data } = await db.from('branch_files').select('path').eq('id', id).maybeSingle()
  if (data?.path) await supabase.storage.from('project-files').remove([data.path])
  const { error } = await db.from('branch_files').delete().eq('id', id)
  revalidatePath('/clients', 'layout')
  return error ? { error: error.message } : {}
}

/** Lien de téléchargement temporaire (10 min). */
export async function branchFileUrlAction(path: string, name: string): Promise<{ url?: string; error?: string }> {
  const supabase = await createServerClient()
  const { data, error } = await supabase.storage.from('project-files').createSignedUrl(path, 600, { download: name })
  return error || !data ? { error: error?.message ?? 'Lien indisponible' } : { url: data.signedUrl }
}

// ── Notes du projet (informatives, à part des commentaires) ──
type NoteWhere = { branchId: string; projectSlug: string }

async function noteQuery({ branchId, projectSlug }: NoteWhere, run: (table: any) => PromiseLike<{ error: unknown; data?: unknown[] | null }>): Promise<{ error?: string }> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const supabase = await createServerClient()
  const { error, data } = await run((supabase as unknown as { from: (t: string) => unknown }).from('branch_notes'))
  if (error || data?.length === 0) return { error: 'Enregistrement impossible. Réessaie.' }
  revalidatePath(`/clients/${projectSlug}/projets/${branchId}`)
  revalidatePath(`/clients/${projectSlug}`)
  return {}
}

export async function addNoteAction(where: NoteWhere, body: string) {
  return noteQuery(where, (t) => t.insert({ branch_id: where.branchId, body: body.trim() }))
}

export async function updateNoteAction(where: NoteWhere, id: string, body: string) {
  return noteQuery(where, (t) => t.update({ body: body.trim(), edited_at: new Date().toISOString() }).eq('id', id).select('id'))
}

export async function deleteNoteAction(where: NoteWhere, id: string) {
  return noteQuery(where, (t) => t.delete().eq('id', id).select('id'))
}
