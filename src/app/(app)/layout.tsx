import type { ReactNode } from 'react'
import { Sidebar } from '@/components/sidebar'

/**
 * Layout for authenticated app routes.
 * Provides the full sidebar from src/components/sidebar.tsx.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <Sidebar />

      {/* Main content */}
      <main className="flex-1 p-6">{children}</main>
    </div>
  )
}
