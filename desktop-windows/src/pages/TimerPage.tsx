import { useState } from 'react'
import * as api from '../lib/api'
import { useTimer } from '../lib/timer'
import type { Project } from '../lib/types'
import { formatElapsed } from '../lib/types'
import { Spinner } from '../components/ui'
import EntryNote from '../components/EntryNote'

export default function TimerPage({ projects, loadingProjects }: { projects: Project[]; loadingProjects: boolean }) {
  const timer = useTimer()
  const [expanded, setExpanded] = useState<string | null>(null)
  const [branches, setBranches] = useState<Record<string, { id: string; name: string }[]>>({})
  const [loadingBranches, setLoadingBranches] = useState<string | null>(null)

  async function toggle(p: Project) {
    if (expanded === p.id) { setExpanded(null); return }
    setExpanded(p.id)
    setLoadingBranches(p.id)
    try {
      const list = await api.getBranchesSimple(p.id)
      setBranches(b => ({ ...b, [p.id]: list }))
    } finally {
      setLoadingBranches(null)
    }
  }

  return (
    <div className="page">
      <div className="stack4">
        <h1 className="title-large">Timer</h1>
        <p className="muted">Démarrez et gérez votre suivi de temps.</p>
      </div>

      {timer.active ? (
        <fieldset className="group">
          <span className="active-label">● TIMER ACTIF</span>
          <div className="row align-start">
            <div className="stack4">
              <span className="timer-branch">{timer.active.branch_name}</span>
              <span className="muted">{timer.active.project_name}</span>
            </div>
            <div className="spacer" />
            <span className="timer-huge">{formatElapsed(timer.elapsed)}</span>
          </div>
          {timer.active.no_budget && <EntryNote key={timer.active.id} entryId={timer.active.id} initial={timer.active.note ?? ''} />}
          <button className="btn btn-danger btn-large btn-block" onClick={timer.stop}>■ Arrêter le timer</button>
        </fieldset>
      ) : (
        <fieldset className="group">
          <div className="row gap12">
            <span className="timer-empty-icon">◷</span>
            <div className="stack2">
              <strong>Aucun timer actif</strong>
              <span className="muted small">Sélectionnez un client et un projet ci-dessous pour démarrer.</span>
            </div>
          </div>
        </fieldset>
      )}

      {!timer.active && (
        <section className="stack12">
          <h3>Démarrer un timer</h3>
          {projects.length === 0 ? (
            <p className="muted">{loadingProjects ? 'Chargement…' : 'Aucun client actif'}</p>
          ) : (
            <div className="timer-grid">
              {projects.map(p => {
                const isOpen = expanded === p.id
                const list = branches[p.id] ?? []
                return (
                  <fieldset key={p.id} className="group">
                    <button className="timer-project" onClick={() => toggle(p)}>
                      <span className="dot" />
                      <span className="strong small grow left">{p.name}</span>
                      <span className="muted tiny-11">{isOpen ? '▴' : '▾'}</span>
                    </button>
                    {isOpen && (
                      loadingBranches === p.id ? <Spinner /> :
                      list.length === 0 ? <span className="muted small indent">Aucun projet</span> :
                      <div className="stack4">
                        {list.map(b => (
                          <button key={b.id} className="timer-branch-btn" disabled={timer.busyBranchId != null} onClick={() => timer.start(b.id)}>
                            <span className="accent tiny">▶</span>
                            <span className="small">{b.name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </fieldset>
                )
              })}
            </div>
          )}
        </section>
      )}

      {timer.error && <p className="error">{timer.error}</p>}
    </div>
  )
}

