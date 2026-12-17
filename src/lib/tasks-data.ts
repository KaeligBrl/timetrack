import { DEFAULT_PRIOS, DEFAULT_STATUSES, type ClientOpt, type PrioOpt, type StatusOpt, type Task, type TaskStatus } from '@/lib/tasks'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Db = { from: (t: string) => any; rpc: (fn: string, args?: Record<string, unknown>) => any }
const db = (s: unknown) => s as Db

export type Person = { id: string; name: string; color: string | null }

export const personName = (p: { first_name?: string | null; last_name?: string | null; full_name?: string | null; email?: string | null } | null) =>
  [p?.first_name].filter(Boolean).join(' ') || p?.full_name || p?.email || 'Membre'

export async function getTasks(supabase: unknown): Promise<Task[]> {
  const { data } = await db(supabase).from('tasks')
    .select('id, client, subject, status, priority, due_date, notes, created_at, completed_at, position, archived_at, task_members(user_id)')
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id, client: r.client ?? null, subject: r.subject, status: r.status as TaskStatus,
    priority: Number(r.priority), due_date: r.due_date, notes: r.notes,
    created_at: r.created_at, completed_at: r.completed_at, position: r.position ?? null, archived_at: r.archived_at ?? null,
    member_ids: ((r.task_members ?? []) as { user_id: string }[]).map((m) => m.user_id),
  }))
}

export async function getTeam(supabase: unknown): Promise<Person[]> {
  const { data } = await db(supabase).from('profiles').select('id, first_name, last_name, full_name, email, color')
  return ((data ?? []) as any[]).map((p) => ({ id: p.id, name: personName(p), color: p.color ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

export type TaskLists = { statuses: StatusOpt[]; prios: PrioOpt[]; clients: ClientOpt[] }

/** Listes modifiables (états, prios, clients) ; valeurs par défaut si indisponibles. */
export async function getTaskLists(supabase: unknown): Promise<TaskLists> {
  const [st, pr, cl] = await Promise.all([
    db(supabase).from('task_statuses').select('key, label, color, position').order('position'),
    db(supabase).from('task_priorities').select('value, label, color').order('value'),
    db(supabase).from('task_clients').select('id, name, color'),
  ])
  const clients = ((cl.data ?? []) as ClientOpt[]).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  return {
    statuses: st.data?.length ? (st.data as StatusOpt[]) : DEFAULT_STATUSES,
    prios: pr.data?.length ? (pr.data as any[]).map((p) => ({ ...p, value: Number(p.value) })) : DEFAULT_PRIOS,
    clients,
  }
}

export async function getAppointments(supabase: unknown): Promise<import('@/lib/todo').Appointment[]> {
  const { data } = await db(supabase).from('appointments')
    .select('id, date, time, client, place, subject, notes, keep_upcoming, repeat_weeks, paused, appointment_members(user_id)')
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id, date: r.date, time: r.time, client: r.client, place: r.place, subject: r.subject, notes: r.notes, keep_upcoming: !!r.keep_upcoming, repeat_weeks: r.repeat_weeks ?? null, paused: !!r.paused,
    member_ids: ((r.appointment_members ?? []) as { user_id: string }[]).map((m) => m.user_id),
  }))
}

/** Lieux des rendez-vous (Réglages To Do) ; valeurs par défaut si la table est vide ou absente. */
export async function getPlaces(supabase: unknown): Promise<import('@/lib/todo').PlaceOpt[]> {
  const { data } = await db(supabase).from('appointment_places').select('id, emoji, label, position').order('position')
  const { DEFAULT_PLACES } = await import('@/lib/todo')
  return data?.length ? (data as import('@/lib/todo').PlaceOpt[]) : DEFAULT_PLACES
}

export async function getQuotes(supabase: unknown): Promise<import('@/lib/todo').Quote[]> {
  const { data } = await db(supabase).from('quotes').select('id, name, client, status, sent_on, decided_on, notes, created_at')
  return (data ?? []) as import('@/lib/todo').Quote[]
}

export async function getAccompaniments(supabase: unknown): Promise<import('@/lib/renewal').Accompaniment[]> {
  const { data } = await db(supabase).from('accompaniments')
    .select('id, client, subject, months, end_date, notes, ended, accompaniment_members(user_id), appointments(date)')
  return ((data ?? []) as any[]).map(({ accompaniment_members, appointments, ...r }) => ({
    ...r,
    member_ids: ((accompaniment_members ?? []) as { user_id: string }[]).map((m) => m.user_id),
    reviews: ((appointments ?? []) as { date: string }[]).map((x) => x.date),
  }))
}
