import { TodoLive } from '@/components/todo-live'

export default function TodoLayout({ children }: { children: React.ReactNode }) {
  return <><TodoLive />{children}</>
}
