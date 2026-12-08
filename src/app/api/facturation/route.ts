import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import { billingCsv, getClients, getReportEntries } from '@/lib/reports'

export async function GET(req: NextRequest) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new NextResponse('Non connecté', { status: 401 })
  const m = req.nextUrl.searchParams.get('mois') ?? ''
  const client = req.nextUrl.searchParams.get('client') ?? 'all'
  const match = /^(\d{4})-(\d{2})$/.exec(m)
  if (!match) return new NextResponse('Mois invalide', { status: 400 })
  const from = new Date(Number(match[1]), Number(match[2]) - 1, 1)
  const to = new Date(Number(match[1]), Number(match[2]), 1)
  const [entries, clients] = await Promise.all([getReportEntries(from, to), getClients()])
  const list = entries.filter((e) => client === 'all' || (e.client_id ?? '') === client)
  return new NextResponse(billingCsv(list, clients), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="SheTime-facturation-${m}.csv"`,
    },
  })
}
