import type { Task, TaskStatus } from '@/lib/tasks'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = { from: (t: string) => any; rpc: (fn: string, args?: Record<string, unknown>) => any }
const db = (s: unknown) => s as Db

export type Person = { id: string; name: string; color: string | null }
export type ClientLite = { id: string; name: string; color: string | null }

export const personName = (p: { first_name?: string | null; last_name?: string | null; full_name?: string | null; email?: string | null } | null) =>
  [p?.first_name, p?.last_name].filter(Boolean).join(' ') || p?.full_name || p?.email || 'Membre'

export async function getTasks(supabase: unknown): Promise<Task[]> {
  const { data } = await db(supabase).from('tasks')
    .select('id, client_id, subject, status, priority, due_date, notes, created_at, completed_at, task_members(user_id)')
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id, client_id: r.client_id, subject: r.subject, status: r.status as TaskStatus,
    priority: r.priority as 1 | 2 | 3, due_date: r.due_date, notes: r.notes,
    created_at: r.created_at, completed_at: r.completed_at,
    member_ids: ((r.task_members ?? []) as { user_id: string }[]).map((m) => m.user_id),
  }))
}

export async function getAllClients(supabase: unknown): Promise<ClientLite[]> {
  const { data } = await db(supabase).rpc('list_task_clients')
  return ((data ?? []) as any[]).map((c) => ({ id: c.id, name: c.name, color: c.color ?? null }))
}

export async function getTeam(supabase: unknown): Promise<Person[]> {
  const { data } = await db(supabase).from('profiles').select('id, first_name, last_name, full_name, email, color')
  return ((data ?? []) as any[]).map((p) => ({ id: p.id, name: personName(p), color: p.color ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}
