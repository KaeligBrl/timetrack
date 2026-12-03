import { useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import type { Session } from '@supabase/supabase-js'
import type { Project } from './lib/types'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import ProjectDetail from './pages/ProjectDetail'
import './App.css'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })
    return () => subscription.unsubscribe()
  }, [])

  if (loading) return <div className="splash">Chargement…</div>
  if (!session) return <Login />

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <span className="logo-dot" />
          <span className="logo-text">TimeTrack</span>
        </div>
        <nav>
          <button
            className={`nav-item ${!selectedProject ? 'active' : ''}`}
            onClick={() => setSelectedProject(null)}
          >
            Projets
          </button>
        </nav>
        <div className="sidebar-bottom">
          <button className="btn-logout" onClick={() => supabase.auth.signOut()}>
            Déconnexion
          </button>
        </div>
      </aside>
      <main className="main-content">
        {selectedProject ? (
          <ProjectDetail
            project={selectedProject}
            onBack={() => setSelectedProject(null)}
          />
        ) : (
          <Dashboard onSelectProject={setSelectedProject} />
        )}
      </main>
    </div>
  )
}
