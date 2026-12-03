import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Project } from '../lib/types'

interface Props {
  onSelectProject: (project: Project) => void
}

export default function Dashboard({ onSelectProject }: Props) {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadProjects()
  }, [])

  async function loadProjects() {
    setLoading(true)
    const { data } = await supabase
      .from('projects')
      .select('*')
      .order('created_at', { ascending: false })
    setProjects(data ?? [])
    setLoading(false)
  }

  const active = projects.filter(p => p.status === 'active')
  const completed = projects.filter(p => p.status === 'completed')

  return (
    <div className="page">
      <h2>Projets</h2>
      {loading ? (
        <p className="muted">Chargement…</p>
      ) : projects.length === 0 ? (
        <p className="muted">Aucun projet. Créez-en un depuis l'app web.</p>
      ) : (
        <>
          {active.length > 0 && (
            <section>
              <h3 className="section-title">En cours</h3>
              <div className="project-grid">
                {active.map(p => (
                  <ProjectCard key={p.id} project={p} onClick={() => onSelectProject(p)} />
                ))}
              </div>
            </section>
          )}
          {completed.length > 0 && (
            <section>
              <h3 className="section-title">Terminés</h3>
              <div className="project-grid">
                {completed.map(p => (
                  <ProjectCard key={p.id} project={p} onClick={() => onSelectProject(p)} />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}

function ProjectCard({ project, onClick }: { project: Project; onClick: () => void }) {
  const dot = project.color ?? '#6366f1'
  return (
    <button className="project-card" onClick={onClick}>
      <div className="project-dot" style={{ background: dot }} />
      <div>
        <p className="project-name">{project.name}</p>
        {project.status === 'completed' && <span className="badge-done">Terminé</span>}
      </div>
    </button>
  )
}
