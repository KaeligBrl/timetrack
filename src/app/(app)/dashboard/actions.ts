'use server'

import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase/server'
import { createProject } from '@/lib/queries'

/**
 * Server action: create a new project from a form submission.
 * Expects formData to contain "name".
 */
export async function createProjectAction(formData: FormData): Promise<{ error: string } | void> {
  const name = (formData.get('name') as string | null)?.trim()
  const memberId = (formData.get('member_id') as string | null)?.trim() || null
  const color = (formData.get('color') as string | null)?.trim() || null
  const budgetRaw = (formData.get('budget_ht') as string | null)?.trim()
  const budget_ht = budgetRaw ? parseFloat(budgetRaw) : null
  if (!name) return { error: 'Le nom du client est obligatoire.' }

  const supabase = await createServerClient()
  // Message renvoyé (pas levé) : en production, Next masque le texte des erreurs.
  try { await createProject(supabase, name, memberId, color, budget_ht) } catch (e) { return { error: e instanceof Error ? e.message : 'Impossible de créer le client.' } }
  revalidatePath('/dashboard')
}
