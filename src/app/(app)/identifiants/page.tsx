import type { Metadata } from 'next'
import { createServerClient } from '@/lib/supabase/server'
import { getProjects } from '@/lib/queries'
import { VaultPage } from '@/components/vault-page'

export const metadata: Metadata = { title: 'Identifiants' }

export default async function IdentifiantsPage() {
  const projects = await getProjects(await createServerClient()).catch(() => [])
  return <VaultPage clients={[...new Set(projects.map((p) => p.name))]} />
}
