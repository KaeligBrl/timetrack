import type { Metadata } from 'next'
import { getClients } from '@/lib/reports'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { saveClientAction, deleteClientAction } from './actions'

export const metadata: Metadata = { title: 'Clients' }

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { edit } = await searchParams
  const clients = await getClients()
  const current = clients.find((c) => c.id === edit)
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Clients</h1>
        <p className="text-sm text-muted-foreground">Fiches clients et TJM négociés. Rattachez un client depuis la page d&apos;un projet.</p>
      </div>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-sm">{current ? `Modifier « ${current.name} »` : 'Nouveau client'}</CardTitle></CardHeader>
        <CardContent>
          <form action={saveClientAction} className="grid gap-3 sm:grid-cols-2" key={current?.id ?? 'new'}>
            {current && <input type="hidden" name="id" value={current.id} />}
            <Input name="name" placeholder="Nom *" required defaultValue={current?.name ?? ''} />
            <Input name="contact_name" placeholder="Contact" defaultValue={current?.contact_name ?? ''} />
            <Input name="email" type="email" placeholder="E-mail" defaultValue={current?.email ?? ''} />
            <Input name="phone" placeholder="Téléphone" defaultValue={current?.phone ?? ''} />
            <Input name="tjm" type="number" min="0" step="1" placeholder="TJM négocié (€ HT / jour)" defaultValue={current?.tjm ?? ''} />
            <Input name="notes" placeholder="Notes" defaultValue={current?.notes ?? ''} />
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit">{current ? 'Enregistrer' : 'Ajouter'}</Button>
              {current && <a href="/clients" className="inline-flex items-center px-3 text-sm text-muted-foreground hover:underline">Annuler</a>}
            </div>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="divide-y p-0">
          {clients.length === 0 && <p className="p-6 text-sm text-muted-foreground">Aucun client.</p>}
          {clients.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{c.name}</p>
                <p className="truncate text-xs text-muted-foreground">{[c.contact_name, c.email, c.phone].filter(Boolean).join(' · ') || '—'}</p>
              </div>
              {c.tjm != null && <span className="rounded-full bg-muted px-2 py-0.5 text-xs">TJM {c.tjm.toLocaleString('fr-FR')} €</span>}
              <a href={`/clients?edit=${c.id}`} className="text-sm font-medium hover:underline">✎ Modifier</a>
              <form action={deleteClientAction}>
                <input type="hidden" name="id" value={c.id} />
                <Button type="submit" variant="ghost" size="sm" className="text-destructive">Supprimer</Button>
              </form>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
