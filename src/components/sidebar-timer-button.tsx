'use client'

import { StartTimerModal } from '@/components/start-timer-modal'
import type { Project } from '@/types/database'

interface SidebarTimerButtonProps {
  projects: Project[]
}

/**
 * Thin client wrapper that renders the StartTimerModal trigger inside the
 * server-component Sidebar. The Sidebar cannot render client components
 * with event handlers directly, so this wrapper carries the 'use client'
 * boundary.
 */
export function SidebarTimerButton({ projects }: SidebarTimerButtonProps) {
  return <StartTimerModal projects={projects} />
}
