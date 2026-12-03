import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

interface Preferences {
  week_start: string
  week_end: string
  day_start: string
  day_end: string
  taux_horaire: number | null
}

interface ProjectRow {
  id: string
  name: string
  status: string
  color: string | null
}

const WEEKDAYS = [
  { value: 'monday', label: 'Lundi' },
  { value: 'tuesday', label: 'Mardi' },
  { value: 'wednesday', label: 'Mercredi' },
  { value: 'thursday', label: 'Jeudi' },
  { value: 'friday', label: 'Vendredi' },
  { value: 'saturday', label: 'Samedi' },
  { value: 'sunday', label: 'Dimanche' },
]

export default function SettingsPage() {
  const [tab, setTab] = useState<'prefs' | 'projets'>('prefs')

  return (
    <div className="page">
      <div>
        <h2>Paramètres</h2>
        <p className="muted">Configuration de votre espace de travail.</p>
      </div>

      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border)', marginBottom: 24 }}>
        {(['prefs', 'projets'] as const).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              background: 'none', border: 'none', cursor: 'pointer',
              padding: '8px 16px', fontSize: 13, fontWeight: 600,
              color: tab === t ? 'var(--accent)' : 'var(--muted)',
              borderBottom: tab === t ? '2px solid var(--accent)' : '2px solid transparent',
              marginBottom: -1,
            }}
          >
            {t === 'prefs' ? 'Préférences' : 'Projets'}
          </button>
        ))}
      </div>

      {tab === 'prefs' && <PreferencesTab />}
      {tab === 'projets' && <ProjectsTab />}
    </div>
  )
}

// ── Onglet Préférences ────────────────────────────────────────────────────────

function PreferencesTab() {
  const [prefs, setPrefs] = useState<Preferences>({
    week_start: 'monday',
    week_end: 'friday',
    day_start: '08:30',
    day_end: '17:00',
    taux_horaire: null,
  })
  const [tauxStr, setTauxStr] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase.rpc('get_preferences').then(({ data }) => {
      if (data) {
        setPrefs({
          week_start: data.week_start ?? 'monday',
          week_end: data.week_end ?? 'friday',
          day_start: data.day_start ?? '08:30',
          day_end: data.day_end ?? '17:00',
          taux_horaire: data.taux_horaire ?? null,
        })
        setTauxStr(data.taux_horaire != null ? String(data.taux_horaire) : '')
      }
      setLoading(false)
    })
  }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    const taux = tauxStr ? parseFloat(tauxStr.replace(',', '.')) : null
    const { error: err } = await supabase.rpc('save_preferences', {
      p_week_start: prefs.week_start,
      p_week_end: prefs.week_end,
      p_day_start: prefs.day_start,
      p_day_end: prefs.day_end,
      p_taux_horaire: taux,
    })
    setSaving(false)
    if (err) {
      setError('Impossible d\'enregistrer les préférences.')
    } else {
      setStatus('Préférences enregistrées ✓')
      setTimeout(() => setStatus(null), 2500)
    }
  }

  if (loading) return <p className="muted">Chargement…</p>

  return (
    <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 560 }}>
      {/* Calendrier */}
      <div className="card">
        <div className="card-header"><h3 className="card-title">Calendrier et horaires</h3></div>
        <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <label className="form-label" style={{ flex: 1, minWidth: 160 }}>Début de semaine
              <select className="field-select" value={prefs.week_start} onChange={e => setPrefs(p => ({ ...p, week_start: e.target.value }))}>
                {WEEKDAYS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </label>
            <label className="form-label" style={{ flex: 1, minWidth: 160 }}>Fin de semaine
              <select className="field-select" value={prefs.week_end} onChange={e => setPrefs(p => ({ ...p, week_end: e.target.value }))}>
                {WEEKDAYS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </label>
          </div>
          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
            <label className="form-label" style={{ flex: 1, minWidth: 120 }}>Début de journée
              <input className="field-input" type="time" value={prefs.day_start} onChange={e => setPrefs(p => ({ ...p, day_start: e.target.value }))} />
            </label>
            <label className="form-label" style={{ flex: 1, minWidth: 120 }}>Fin de journée
              <input className="field-input" type="time" value={prefs.day_end} onChange={e => setPrefs(p => ({ ...p, day_end: e.target.value }))} />
            </label>
          </div>
        </div>
      </div>

      {/* Facturation */}
      <div className="card">
        <div className="card-header"><h3 className="card-title">Facturation</h3></div>
        <div className="card-body">
          <label className="form-label">Taux horaire par défaut
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                className="field-input"
                type="number"
                min="0"
                step="0.01"
                placeholder="ex : 85"
                value={tauxStr}
                onChange={e => setTauxStr(e.target.value)}
                style={{ maxWidth: 120 }}
              />
              <span className="muted" style={{ fontSize: 13 }}>€/h HT</span>
            </div>
            <span className="muted-xs">Utilisé pour calculer la rentabilité des projets.</span>
          </label>
        </div>
      </div>

      {error && <p style={{ color: 'var(--red)', fontSize: 13 }}>{error}</p>}
      {status && <p style={{ color: 'var(--accent)', fontSize: 13 }}>{status}</p>}

      <div>
        <button className="btn btn-primary" type="submit" disabled={saving}>
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </form>
  )
}

// ── Onglet Projets ────────────────────────────────────────────────────────────

function ProjectsTab() {
  const [projects, setProjects] = useState<ProjectRow[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => { loadProjects() }, [])

  async function loadProjects() {
    setLoading(true)
    const { data } = await supabase
      .from('projects')
      .select('id, name, status, color')
      .order('name')
    if (data) setProjects(data as ProjectRow[])
    setLoading(false)
  }

  async function createProject(e: React.FormEvent) {
    e.preventDefault()
    setCreateError(null)
    setCreating(true)
    const slug = newName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    const { error } = await supabase.from('projects').insert({ name: newName, slug })
    setCreating(false)
    if (error) {
      setCreateError('Erreur lors de la création.')
    } else {
      setNewName('')
      setShowCreate(false)
      await loadProjects()
    }
  }

  async function setStatus(id: string, status: string) {
    setActionError(null)
    const { error } = await supabase.from('projects').update({ status }).eq('id', id)
    if (error) setActionError('Erreur lors de la mise à jour.')
    else await loadProjects()
  }

  const active = projects.filter(p => p.status === 'active')
  const others = projects.filter(p => p.status !== 'active')

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 640 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h3 style={{ margin: 0 }}>Tous les projets</h3>
        <button className="btn btn-primary btn-sm" onClick={() => setShowCreate(!showCreate)}>
          {showCreate ? 'Annuler' : '+ Nouveau projet'}
        </button>
      </div>

      {showCreate && (
        <div className="card">
          <div className="card-body">
            <form onSubmit={createProject} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                className="field-input"
                placeholder="Nom du projet"
                value={newName}
                onChange={e => { setNewName(e.target.value); setCreateError(null) }}
                required
                style={{ flex: 1, minWidth: 200 }}
              />
              <button className="btn btn-primary" type="submit" disabled={creating || !newName}>
                {creating ? '…' : 'Créer'}
              </button>
            </form>
            {createError && <p style={{ color: 'var(--red)', fontSize: 12, marginTop: 8 }}>{createError}</p>}
          </div>
        </div>
      )}

      {actionError && <p style={{ color: 'var(--red)', fontSize: 13 }}>{actionError}</p>}

      {loading ? <p className="muted">Chargement…</p> : (
        <>
          {active.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {active.map(p => (
                <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'var(--card-bg)', borderRadius: 8, border: '1px solid var(--border)' }}>
                  <div style={{ width: 8, height: 8, borderRadius: '50%', background: p.color ?? 'var(--accent)', flexShrink: 0 }} />
                  <span style={{ flex: 1, fontSize: 13, fontWeight: 500 }}>{p.name}</span>
                  <button className="btn btn-xs btn-outline" style={{ color: 'var(--muted)' }} onClick={() => setStatus(p.id, 'archived')}>Archiver</button>
                </div>
              ))}
            </div>
          )}
          {others.length > 0 && (
            <>
              <p className="muted-xs" style={{ marginTop: 8 }}>Archivés / Terminés</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {others.map(p => (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', background: 'var(--card-bg)', borderRadius: 8, border: '1px solid var(--border)', opacity: 0.7 }}>
                    <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--muted)', flexShrink: 0 }} />
                    <span style={{ flex: 1, fontSize: 13 }}>{p.name}</span>
                    <span style={{ fontSize: 11, color: 'var(--muted)', padding: '2px 8px', background: 'var(--border)', borderRadius: 10 }}>
                      {p.status === 'archived' ? 'Archivé' : 'Terminé'}
                    </span>
                    <button className="btn btn-xs btn-outline" onClick={() => setStatus(p.id, 'active')}>Réactiver</button>
                  </div>
                ))}
              </div>
            </>
          )}
          {projects.length === 0 && (
            <div className="empty-state"><p className="empty-title">Aucun projet</p></div>
          )}
        </>
      )}
    </div>
  )
}
