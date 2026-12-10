import type { Metadata } from 'next'
import { createServerClient } from '@/lib/supabase/server'
import { getQuotes, getTaskLists } from '@/lib/tasks-data'
import { QuotesTable } from '@/components/quotes-table'

export const metadata: Metadata = { title: 'Devis' }

export default async function DevisPage() {
  const supabase = await createServerClient()
  const [items, lists] = await Promise.all([getQuotes(supabase), getTaskLists(supabase)])
  return <QuotesTable items={items} clients={lists.clients.map((c) => c.name)} />
}
