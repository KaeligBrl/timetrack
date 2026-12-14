'use client'
import { useEffect, useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { uniquePresence, type PresenceUser } from '@/lib/avatar'
import { PersonAvatar } from '@/components/person-avatar'

/** Pastilles des personnes connectées en ce moment au To Do (web + app, même canal Realtime). */
export function TodoPresence({ me }: { me: PresenceUser | null }) {
  const [people, setPeople] = useState<PresenceUser[]>(me ? [me] : [])
  const [zoom, setZoom] = useState<PresenceUser | null>(null)
  useEffect(() => {
    if (!me) return
    const supabase = createBrowserClient()
    const ch = supabase.channel('todo-presence', { config: { presence: { key: me.id } } })
    ch.on('presence', { event: 'sync' }, () => setPeople(uniquePresence(ch.presenceState<PresenceUser>() as Record<string, PresenceUser[]>)))
    ch.subscribe((status) => { if (status === 'SUBSCRIBED') ch.track(me) })
    return () => { supabase.removeChannel(ch) }
  }, [me?.id, me?.avatar_url, me?.name, me?.color]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!people.length) return null
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span>En ligne</span>
      <div className="flex gap-1.5">
        {people.map((p) => (
          <button type="button" key={p.id} onClick={() => setZoom(p)} className="relative cursor-zoom-in" title={p.id === me?.id ? `${p.name} (toi)` : p.name}>
            <PersonAvatar name={p.name} color={p.color} src={p.avatar_url} size={28} className="ring-2 ring-background" />
            <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-green-500 ring-2 ring-background" />
          </button>
        ))}
      </div>
      {zoom && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60" onClick={() => setZoom(null)}>
          <div className="flex flex-col items-center gap-3" onClick={(e) => e.stopPropagation()}>
            <PersonAvatar name={zoom.name} color={zoom.color} src={zoom.avatar_url} size={280} className="shadow-2xl ring-4 ring-white" />
            <span className="rounded-full bg-background px-3 py-1 text-sm font-medium text-foreground">{zoom.name}</span>
            <button type="button" onClick={() => setZoom(null)} className="text-sm text-white/80 hover:text-white">Fermer</button>
          </div>
        </div>
      )}
    </div>
  )
}
