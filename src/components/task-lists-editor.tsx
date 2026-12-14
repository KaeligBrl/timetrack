'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { DONE, chipStyle, nextPrioValue, type Task } from '@/lib/tasks'
import type { TaskLists } from '@/lib/tasks-data'
import { listAction } from '@/app/(app)/taches/actions'
import { PLACE_EMOJIS, placeText, type Appointment, type PlaceOpt } from '@/lib/todo'

type Row = { id: string; label: string; color: string; locked?: boolean; used: number }
type Table = 'task_statuses' | 'task_priorities' | 'task_clients' | 'appointment_places'

/** Écran de gestion des listes de la liste des tâches (états, prios, clients). */
export function TaskListsEditor({ lists, tasks, places, appointments }: { lists: TaskLists; tasks: Task[]; places: PlaceOpt[]; appointments: Appointment[] }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function run(table: Table, op: 'add' | 'update' | 'delete', id: string | null, data: Record<string, unknown> = {}) {
    const fd = new FormData()
    fd.set('table', table); fd.set('op', op); fd.set('data', JSON.stringify(data))
    if (id != null) fd.set('id', id)
    start(async () => {
      const r = await listAction(fd)
      setError(r.error ?? null)
      router.refresh()
    })
  }

  const count = (pred: (t: Task) => boolean) => tasks.filter(pred).length
  const statuses: Row[] = lists.statuses.map((s) => ({ id: s.key, label: s.label, color: s.color, locked: s.key === DONE, used: count((t) => t.status === s.key) }))
  const prios: Row[] = lists.prios.map((p) => ({ id: String(p.value), label: p.label, color: p.color, used: count((t) => t.priority === p.value) }))
  const clients: Row[] = lists.clients.map((c) => ({ id: c.id, label: c.name, color: c.color ?? '#94a3b8', used: count((t) => (t.client ?? '').toLowerCase() === c.name.toLowerCase()) }))

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/taches" className="text-sm text-muted-foreground hover:text-foreground">← To Do</Link>
        <h1 className="text-2xl font-semibold tracking-tight">Réglages To Do</h1>
        {pending && <span className="text-xs text-muted-foreground">Enregistrement…</span>}
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}

      <Section title="États" rows={statuses} nameField="label"
        onAdd={(label) => run('task_statuses', 'add', null, { label, color: '#94a3b8', position: Math.max(0, ...lists.statuses.filter((s) => s.key !== DONE).map((s) => s.position)) + 1 })}
        onUpdate={(id, d) => run('task_statuses', 'update', id, d)}
        onDelete={(id) => run('task_statuses', 'delete', id)} />
      <Section title="Prios" rows={prios} nameField="label" hint="Triées de la plus urgente à la moins urgente."
        onAdd={(label) => run('task_priorities', 'add', null, { value: nextPrioValue(lists.prios), label, color: '#94a3b8' })}
        onUpdate={(id, d) => run('task_priorities', 'update', id, d)}
        onDelete={(id) => run('task_priorities', 'delete', id)} />
      <Section title="Clients" rows={clients} nameField="name" hint="Renommer un client renomme aussi ses tâches."
        onAdd={(name) => run('task_clients', 'add', null, { name })}
        onUpdate={(id, d) => run('task_clients', 'update', id, d)}
        onDelete={(id) => run('task_clients', 'delete', id)} />
      <PlacesSection places={places} appointments={appointments}
        onAdd={(emoji, label) => run('appointment_places', 'add', null, { emoji, label, position: Math.max(0, ...places.map((p) => p.position)) + 1 })}
        onUpdate={(id, d) => run('appointment_places', 'update', id, d)}
        onDelete={(id) => run('appointment_places', 'delete', id)} />
    </div>
  )
}

function Section({ title, hint, rows, nameField, onAdd, onUpdate, onDelete }: {
  title: string; hint?: string; rows: Row[]; nameField: 'label' | 'name'
  onAdd: (name: string) => void; onUpdate: (id: string, d: Record<string, unknown>) => void; onDelete: (id: string) => void
}) {
  const [adding, setAdding] = useState('')
  const [confirm, setConfirm] = useState<string | null>(null)
  return (
    <section className="rounded-lg border">
      <div className="border-b bg-muted/40 px-4 py-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <ul className="divide-y">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-3 px-4 py-2">
            <input type="color" defaultValue={r.color} title="Couleur" className="h-7 w-9 cursor-pointer rounded border bg-transparent"
              onBlur={(e) => { if (e.target.value !== r.color) onUpdate(r.id, { color: e.target.value }) }} />
            <input defaultValue={r.label} key={r.label} className="h-8 flex-1 rounded-md border bg-transparent px-2 text-sm"
              onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== r.label) onUpdate(r.id, { [nameField]: v }) }}
              onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
            <span className="rounded-md px-2 py-0.5 text-xs font-medium" style={chipStyle(r.color)}>{r.label}</span>
            <span className="w-20 text-right text-xs text-muted-foreground">{r.used} tâche{r.used > 1 ? 's' : ''}</span>
            {r.locked ? <span className="w-16 text-right text-xs text-muted-foreground" title="Sert à masquer les tâches finies">fixe</span>
              : confirm === r.id ? (
                <span className="flex w-16 justify-end gap-2 text-xs">
                  <button type="button" className="font-medium text-destructive hover:underline" onClick={() => { setConfirm(null); onDelete(r.id) }}>Oui</button>
                  <button type="button" className="text-muted-foreground hover:underline" onClick={() => setConfirm(null)}>Non</button>
                </span>
              ) : (
                <button type="button" disabled={r.used > 0} title={r.used > 0 ? 'Utilisé par des tâches : change-les d’abord' : 'Supprimer'}
                  onClick={() => setConfirm(r.id)} className="w-16 text-right text-xs text-muted-foreground hover:text-destructive disabled:opacity-40">Supprimer</button>
              )}
          </li>
        ))}
      </ul>
      <form className="flex gap-2 border-t px-4 py-2" onSubmit={(e) => { e.preventDefault(); const v = adding.trim(); if (v) { onAdd(v); setAdding('') } }}>
        <input value={adding} onChange={(e) => setAdding(e.target.value)} placeholder={`Ajouter dans ${title.toLowerCase()}…`} className="h-8 flex-1 rounded-md border bg-transparent px-2 text-sm" />
        <button type="submit" className="h-8 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:opacity-90">+ Ajouter</button>
      </form>
    </section>
  )
}

function EmojiInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen(!open)} title="Choisir l’emoji" className="h-8 w-10 rounded-md border text-lg leading-none hover:bg-muted">{value || '＋'}</button>
      {open && (
        <div className="absolute left-0 top-full z-30 mt-1 w-56 rounded-md border bg-popover p-2 shadow-lg" onMouseLeave={() => setOpen(false)}>
          <div className="grid grid-cols-7 gap-1">
            {PLACE_EMOJIS.map((e) => <button key={e} type="button" className="rounded p-1 text-lg hover:bg-muted" onClick={() => { onChange(e); setOpen(false) }}>{e}</button>)}
          </div>
          <input placeholder="Autre (⌃⌘ Espace)" defaultValue="" maxLength={8} className="mt-2 h-7 w-full rounded border bg-transparent px-2 text-sm"
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); const v = (e.target as HTMLInputElement).value.trim(); if (v) { onChange(v); setOpen(false) } } }} />
        </div>
      )}
    </div>
  )
}

function PlacesSection({ places, appointments, onAdd, onUpdate, onDelete }: {
  places: PlaceOpt[]; appointments: Appointment[]
  onAdd: (emoji: string, label: string) => void; onUpdate: (id: string, d: Record<string, unknown>) => void; onDelete: (id: string) => void
}) {
  const [emoji, setEmoji] = useState('📍')
  const [label, setLabel] = useState('')
  const [confirm, setConfirm] = useState<string | null>(null)
  const used = (p: PlaceOpt) => appointments.filter((a) => a.place === placeText(p)).length
  return (
    <section className="rounded-lg border">
      <div className="border-b bg-muted/40 px-4 py-2">
        <h2 className="text-sm font-semibold">Lieux des rendez-vous</h2>
        <p className="text-xs text-muted-foreground">Proposés dans la colonne Lieu. Changer l’emoji ou le nom met à jour les rendez-vous concernés.</p>
      </div>
      <ul className="divide-y">
        {places.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-4 py-2">
            <EmojiInput value={p.emoji} onChange={(v) => { if (v !== p.emoji) onUpdate(p.id, { emoji: v }) }} />
            <input defaultValue={p.label} key={p.label} className="h-8 flex-1 rounded-md border bg-transparent px-2 text-sm"
              onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== p.label) onUpdate(p.id, { label: v }) }}
              onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
            <span className="w-24 text-right text-xs text-muted-foreground">{used(p)} rdv</span>
            {confirm === p.id ? (
              <span className="flex w-16 justify-end gap-2 text-xs">
                <button type="button" className="font-medium text-destructive hover:underline" onClick={() => { setConfirm(null); onDelete(p.id) }}>Oui</button>
                <button type="button" className="text-muted-foreground hover:underline" onClick={() => setConfirm(null)}>Non</button>
              </span>
            ) : <button type="button" onClick={() => setConfirm(p.id)} className="w-16 text-right text-xs text-muted-foreground hover:text-destructive">Supprimer</button>}
          </li>
        ))}
      </ul>
      <form className="flex gap-2 border-t px-4 py-2" onSubmit={(e) => { e.preventDefault(); const v = label.trim(); if (v) { onAdd(emoji, v); setLabel(''); setEmoji('📍') } }}>
        <EmojiInput value={emoji} onChange={setEmoji} />
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ajouter un lieu…" className="h-8 flex-1 rounded-md border bg-transparent px-2 text-sm" />
        <button type="submit" className="h-8 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground hover:opacity-90">+ Ajouter</button>
      </form>
    </section>
  )
}
