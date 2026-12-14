import { TodoLive } from '@/components/todo-live'
import { TodoPresence } from '@/components/todo-presence'
import { createServerClient } from '@/lib/supabase/server'
import { personName } from '@/lib/tasks-data'

export default async function TodoLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  const { data: p } = user
    ? await supabase.from('profiles').select('first_name, last_name, full_name, email, color, avatar_url').eq('id', user.id).maybeSingle()
    : { data: null }
  const me = user ? { id: user.id, name: personName(p ?? { email: user.email }), color: p?.color ?? null, avatar_url: p?.avatar_url ?? null } : null
  return (
    <>
      <TodoLive />
      <div className="mb-2 flex justify-end"><TodoPresence me={me} /></div>
      {children}
    </>
  )
}
