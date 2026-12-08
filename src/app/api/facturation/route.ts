import { NextResponse, type NextRequest } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import { billingCsv, getReportEntries } from '@/lib/reports'

export async function GET(req: NextRequest) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return new NextResponse('Non connecté', { status: 401 })
  const m = req.nextUrl.searchParams.get('mois') ?? ''
  const project = req.nextUrl.searchParams.get('projet') ?? 'all'
  const match = /^(\d{4})-(\d{2})$/.exec(m)
  if (!match) return new NextResponse('Mois invalide', { status: 400 })
  const from = new Date(Number(match[1]), Number(match[2]) - 1, 1)
  const to = new Date(Number(match[1]), Number(match[2]), 1)
  const entries = await getReportEntries(from, to)
  const list = entries.filter((e) => project === 'all' || e.project_id === project)
  return new NextResponse(billingCsv(list), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="SheTime-facturation-${m}.csv"`,
    },
  })
}
