'use server'

import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase/server'

export async function updateProfileAction(formData: FormData): Promise<void> {
  const firstName = (formData.get('first_name') as string | null)?.trim() ?? ''
  const lastName = (formData.get('last_name') as string | null)?.trim() ?? ''

  if (!firstName || !lastName) {
    throw new Error('Le prénom et le nom sont obligatoires.')
  }

  const supabase = await createServerClient()
  const { error } = await supabase.auth.updateUser({
    data: {
      first_name: firstName,
      last_name: lastName,
      full_name: firstName + ' ' + lastName,
    },
  })

  if (error) throw new Error(error.message)

  revalidatePath('/profile')
  revalidatePath('/dashboard')
  revalidatePath('/projects/[id]', 'page')
}
