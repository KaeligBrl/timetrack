import { useEffect, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { supabase } from './lib/supabase'
import type { Session } from '@supabase/supabase-js'
import type { Project, Branch } from './lib/types'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import ProjectDetail from './pages/ProjectDetail'
import TacheDetail from './pages/TacheDetail'
import TimerPage from './pages/TimerPage'
import SettingsPage from './pages/SettingsPage'
import ProfilePage from './pages/ProfilePage'
import './App.css'

type View =
  | { type: 'dashboard' }
  | { type: 'timer' }
  | { type: 'settings' }
  | { type: 'profile' }
  | { type: 'project'; project: Project }
  | { type: 'tache'; branch: Branch; project: Project }

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<View>({ type: 'dashboard' })
  const [updateVersion, setUpdateVersion] = useState<string | null>(null)
  const [updating, setUpdating] = useState(false)

  useEffect(() => {
    // Check for updates silently on startup
    invoke<string | null>('check_for_update').then(v => { if (v) setUpdateVersion(v) }).catch(() => {})
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
      if (!session) setView({ type: 'dashboard' })
    })
    return () => subscription.unsubscribe()
  }, [])

  if (loading) return <div className="splash">Chargement…</div>
  if (!session) return <Login />

  const userId = session.user?.id ?? null

  const navLabel = () => {
    if (view.type === 'tache') return view.project.name
    if (view.type === 'project') return view.project.name
    return 'Projets'
  }

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <span className="logo-dot" />
          <span className="logo-text">TimeTrack</span>
        </div>
        <nav>
          <button
            className={`nav-item ${view.type === 'dashboard' ? 'active' : ''}`}
            onClick={() => setView({ type: 'dashboard' })}
          >
            Projets
          </button>
          <button
            className={`nav-item ${view.type === 'timer' ? 'active' : ''}`}
            onClick={() => setView({ type: 'timer' })}
          >
            Timer
          </button>
          <button
            className={`nav-item ${view.type === 'settings' ? 'active' : ''}`}
            onClick={() => setView({ type: 'settings' })}
          >
            Paramètres
          </button>
          {view.type !== 'dashboard' && view.type !== 'timer' && view.type !== 'settings' && view.type !== 'profile' && (
            <button className="nav-item nav-item-sub active" onClick={() => {
              if (view.type === 'tache') setView({ type: 'project', project: view.project })
            }}>
              {navLabel()}
            </button>
          )}
        </nav>
        <div className="sidebar-bottom">
          {updateVersion && (
            <button
              className="btn-update"
              disabled={updating}
              onClick={async () => {
                setUpdating(true)
                await invoke('install_update').catch(() => setUpdating(false))
              }}
            >
              {updating ? 'Installation…' : `↑ Mise à jour v${updateVersion}`}
            </button>
          )}
          <button
            className={`nav-item ${view.type === 'profile' ? 'active' : ''}`}
            style={{ textAlign: 'left', fontSize: 12 }}
            onClick={() => setView({ type: 'profile' })}
          >
            <span style={{ display: 'block', fontWeight: 600 }}>Mon profil</span>
            <span style={{ color: 'var(--muted)', fontWeight: 400 }}>{session.user?.email}</span>
          </button>
        </div>
      </aside>
      <main className="main-content">
        {view.type === 'dashboard' && (
          <Dashboard onSelectProject={p => setView({ type: 'project', project: p })} />
        )}
        {view.type === 'project' && (
          <ProjectDetail
            project={view.project}
            onBack={() => setView({ type: 'dashboard' })}
            onSelectBranch={b => setView({ type: 'tache', branch: b, project: view.project })}
            currentUserId={userId}
          />
        )}
        {view.type === 'timer' && <TimerPage />}
        {view.type === 'settings' && <SettingsPage />}
        {view.type === 'profile' && (
          <ProfilePage
            userEmail={session.user?.email}
            onSignOut={() => supabase.auth.signOut()}
          />
        )}
        {view.type === 'tache' && (
          <TacheDetail
            branch={view.branch}
            projectName={view.project.name}
            projectId={view.project.id}
            onBack={() => setView({ type: 'project', project: view.project })}
            currentUserId={userId}
            projectCreatedBy={view.project.created_by}
          />
        )}
      </main>
    </div>
  )
}
