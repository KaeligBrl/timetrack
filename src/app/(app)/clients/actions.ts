'use server'
import { revalidatePath } from 'next/cache'
import { untypedClient } from '@/lib/reports'

export async function saveClientAction(formData: FormData): Promise<void> {
  const id = (formData.get('id') as string) || null
  const str = (k: string) => ((formData.get(k) as string) ?? '').trim() || null
  const name = str('name')
  if (!name) return
  const tjmRaw = str('tjm')
  const tjm = tjmRaw ? parseFloat(tjmRaw.replace(',', '.')) : null
  const body = { name, contact_name: str('contact_name'), email: str('email'), phone: str('phone'), tjm: Number.isFinite(tjm) ? tjm : null, notes: str('notes') }
  const sb = await untypedClient()
  if (id) await sb.from('clients').update(body).eq('id', id)
  else await sb.from('clients').insert(body)
  revalidatePath('/clients')
}

export async function deleteClientAction(formData: FormData): Promise<void> {
  const id = formData.get('id') as string
  if (!id) return
  const sb = await untypedClient()
  await sb.from('clients').delete().eq('id', id)
  revalidatePath('/clients')
}
