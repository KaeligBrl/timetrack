'use server'

import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

type SignupInput = {
  firstName: string
  lastName: string
  email: string
  password: string
}

export async function signUp(input: SignupInput): Promise<{ error?: string; message?: string }> {
  const firstName = input.firstName.trim()
  const lastName = input.lastName.trim()
  const email = input.email.trim().toLowerCase()

  if (!firstName || !lastName || !email || input.password.length < 8) {
    return { error: 'Veuillez renseigner tous les champs. Le mot de passe doit contenir au moins 8 caractères.' }
  }

  const supabase = await createServerClient()
  const { data, error } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: {
      data: {
        first_name: firstName,
        last_name: lastName,
        full_name: firstName + ' ' + lastName,
      },
    },
  })

  if (error) return { error: error.message }

  if (data.session) redirect('/dashboard')

  return {
    message: 'Votre compte a été créé. Consultez votre boîte e-mail pour confirmer votre adresse avant de vous connecter.',
  }
}
