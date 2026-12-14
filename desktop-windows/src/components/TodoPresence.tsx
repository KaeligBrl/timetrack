import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { uniquePresence, type PresenceUser } from '../lib/avatar'
import { Avatar } from './ui'

/** Pastilles des personnes connectées en ce moment au To Do (même canal Realtime que le web). */
export default function TodoPresence({ me }: { me: PresenceUser | null }) {
  const [people, setPeople] = useState<PresenceUser[]>(me ? [me] : [])
  const [zoom, setZoom] = useState<PresenceUser | null>(null)
  useEffect(() => {
    if (!me) return
    const ch = supabase.channel('todo-presence', { config: { presence: { key: me.id } } })
    ch.on('presence', { event: 'sync' }, () => setPeople(uniquePresence(ch.presenceState<PresenceUser>() as Record<string, PresenceUser[]>)))
    ch.subscribe(status => { if (status === 'SUBSCRIBED') ch.track(me) })
    return () => { supabase.removeChannel(ch) }
  }, [me?.id, me?.avatar_url, me?.name, me?.color]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!people.length) return null
  return (
    <div className="presence">
      <span className="muted tiny-11">En ligne</span>
      <div className="presence-stack">
        {people.map(p => (
          <span key={p.id} className="presence-item" style={{ cursor: 'zoom-in' }} onClick={() => setZoom(p)} title={p.id === me?.id ? `${p.name} (toi)` : p.name}>
            <Avatar name={p.name} size={28} hex={p.color} src={p.avatar_url} />
            <span className="presence-dot" />
          </span>
        ))}
      </div>
      {zoom && (
        <div className="avatar-zoom" onClick={() => setZoom(null)}>
          <div className="stack12" style={{ alignItems: 'center' }} onClick={e => e.stopPropagation()}>
            <Avatar name={zoom.name} size={280} hex={zoom.color} src={zoom.avatar_url} />
            <span className="avatar-zoom-name">{zoom.name}</span>
            <button className="avatar-zoom-close" onClick={() => setZoom(null)}>Fermer</button>
          </div>
        </div>
      )}
    </div>
  )
}
