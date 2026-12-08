import { createServerClient } from '@/lib/supabase/server'
import { HOURS_PER_DAY } from '@/lib/days'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Untyped = { from: (t: string) => any; rpc: (fn: string, a: Record<string, unknown>) => any }
export async function untypedClient(): Promise<Untyped> {
  return (await createServerClient()) as unknown as Untyped
}

export type Client = { id: string; name: string; contact_name: string | null; email: string | null; phone: string | null; tjm: number | null; notes: string | null }
export type OverviewBranch = {
  id: string; name: string; project_id: string; project_name: string; project_slug: string; client_id: string | null
  allocated_hours: number; budget_ht: number | null; status: string; due_date: string | null; logged_seconds: number
  assignees: { id: string; name: string; color: string | null }[]
}
export type ReportEntry = {
  id: string; started_at: string; duration_seconds: number; note: string | null; user_id: string; user_name: string
  branch_name: string; project_name: string; client_id: string | null
}

const person = (p: any) => [p?.first_name, p?.last_name].filter(Boolean).join(' ') || p?.full_name || p?.email || 'Membre'
const dur = (e: any) => e.duration_seconds > 0 ? e.duration_seconds
  : Math.max(0, Math.floor(((e.ended_at ? new Date(e.ended_at).getTime() : Date.now()) - new Date(e.started_at).getTime()) / 1000))

export async function getClients(): Promise<Client[]> {
  const sb = await untypedClient()
  const { data } = await sb.from('clients').select('id, name, contact_name, email, phone, tjm, notes').order('name')
  return ((data ?? []) as Client[]).map((c) => ({ ...c, tjm: c.tjm == null ? null : Number(c.tjm) }))
}

export async function getOverviewBranches(): Promise<OverviewBranch[]> {
  const sb = await untypedClient()
  const { data: raw } = await sb.from('branches')
    .select('id, name, project_id, allocated_hours, budget_ht, status, due_date, projects!inner(name, slug, client_id), branch_assignments(user_id, profiles(first_name, last_name, full_name, color))')
  const rows = (raw ?? []) as any[]
  const secs: Record<string, number> = {}
  const ids = rows.map((b) => b.id)
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await sb.from('time_entries').select('branch_id, started_at, ended_at, duration_seconds').in('branch_id', ids.slice(i, i + 200))
    for (const e of (data ?? []) as any[]) secs[e.branch_id] = (secs[e.branch_id] ?? 0) + dur(e)
  }
  return rows.map((b) => ({
    id: b.id, name: b.name, project_id: b.project_id, project_name: b.projects.name, project_slug: b.projects.slug,
    client_id: b.projects.client_id ?? null, allocated_hours: Number(b.allocated_hours ?? 0),
    budget_ht: b.budget_ht == null ? null : Number(b.budget_ht), status: b.status ?? 'active', due_date: b.due_date ?? null,
    logged_seconds: secs[b.id] ?? 0,
    assignees: (b.branch_assignments ?? []).map((a: any) => ({ id: a.user_id, name: person(a.profiles), color: a.profiles?.color ?? null })),
  }))
}

export async function getReportEntries(from: Date, to: Date): Promise<ReportEntry[]> {
  const sb = await untypedClient()
  const { data } = await sb.from('time_entries')
    .select('id, started_at, ended_at, duration_seconds, note, user_id, branches!inner(name, projects!inner(name, client_id)), profiles(first_name, last_name, full_name, email)')
    .gte('started_at', from.toISOString()).lt('started_at', to.toISOString()).not('ended_at', 'is', null).order('started_at')
  return ((data ?? []) as any[]).map((e) => ({
    id: e.id, started_at: e.started_at, duration_seconds: dur(e), note: e.note ?? null, user_id: e.user_id, user_name: person(e.profiles),
    branch_name: e.branches.name, project_name: e.branches.projects.name, client_id: e.branches.projects.client_id ?? null,
  }))
}

export function billingCsv(entries: ReportEntry[], clients: Client[]): string {
  const byId = new Map(clients.map((c) => [c.id, c]))
  const n = (x: number) => (Math.round(x * 100) / 100).toLocaleString('fr-FR')
  const esc = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  const lines = [['Client', 'Projet', 'Tâche', 'Date', 'Personne', 'Heures', 'Jours', 'TJM', 'Montant HT', 'Note'].join(';')]
  for (const e of entries) {
    const c = e.client_id ? byId.get(e.client_id) : undefined
    const h = e.duration_seconds / 3600
    const j = h / HOURS_PER_DAY
    lines.push([c?.name ?? 'Sans client', e.project_name, e.branch_name, new Date(e.started_at).toLocaleDateString('fr-FR'), e.user_name,
      n(h), n(j), c?.tjm != null ? n(c.tjm) : '', c?.tjm != null ? n(j * c.tjm) : '', e.note ?? ''].map((v) => esc(String(v))).join(';'))
  }
  return '﻿' + lines.join('\r\n')
}
