'use server'

import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase/server'

export async function updateCalendarEntryAction(
  entryId: string,
  startedAt: string,
  endedAt: string,
): Promise<{ success: true } | { error: string }> {
  const start = new Date(startedAt)
  const end = new Date(endedAt)
  if (!entryId || !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
    return { error: 'Plage horaire invalide.' }
  }

  const supabase = await createServerClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { error: 'Vous devez être connecté.' }

  const { data, error } = await supabase.rpc('update_time_entry_range', {
    p_entry_id: entryId,
    p_started_at: start.toISOString(),
    p_ended_at: end.toISOString(),
  })

  if (error) return { error: error.message }
  if (!data) return { error: 'Activité introuvable ou non modifiable.' }

  revalidatePath('/dashboard')
  revalidatePath('/projects/[id]', 'page')
  return { success: true }
}

export async function deleteCalendarEntryAction(entryId: string): Promise<{ success: true } | { error: string }> {
  if (!entryId) return { error: 'Activité introuvable.' }

  const supabase = await createServerClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { error: 'Vous devez être connecté.' }

  const { data, error } = await supabase
    .from('time_entries')
    .delete()
    .eq('id', entryId)
    .eq('user_id', user.id)
    .select('id')
    .maybeSingle()

  if (error) return { error: error.message }
  if (!data) return { error: 'Activité introuvable ou non supprimable.' }

  revalidatePath('/dashboard')
  revalidatePath('/projects/[id]', 'page')
  return { success: true }
}
