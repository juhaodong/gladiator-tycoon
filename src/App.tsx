import { useEffect } from 'react'

import { Button } from './components/Button'
import { BattlePage } from './pages/BattlePage'
import { BattleSetupPage } from './pages/BattleSetupPage'
import { CalendarPage } from './pages/CalendarPage'
import { CollectionPage } from './pages/CollectionPage'
import { FighterDetailPage } from './pages/FighterDetailPage'
import { HomePage } from './pages/HomePage'
import { RecruitPage } from './pages/RecruitPage'
import { SignInPage } from './pages/SignInPage'
import { useAuthStore } from './store/auth'
import { useSaveStore } from './store/save'
import { useUIStore } from './store/ui'

export default function App() {
  const user = useAuthStore((s) => s.user)
  const authLoading = useAuthStore((s) => s.loading)
  const initAuth = useAuthStore((s) => s.init)
  const loadFor = useSaveStore((s) => s.loadFor)
  const save = useSaveStore((s) => s.save)
  const saveLoading = useSaveStore((s) => s.loading)
  const saveError = useSaveStore((s) => s.error)
  const page = useUIStore((s) => s.page)

  useEffect(() => {
    return initAuth()
  }, [initAuth])

  useEffect(() => {
    if (user && !save && !saveLoading && !saveError) {
      const managerName = user.displayName ?? user.email ?? '匿名经理'
      void loadFor(user.uid, managerName)
    }
  }, [user, save, saveLoading, saveError, loadFor])

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center text-stone-400">加载中……</main>
    )
  }

  if (!user) return <SignInPage />

  if (saveError && !save) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
        <p className="mb-2 text-blood-600">存档拉取失败</p>
        <p className="mb-4 font-mono text-xs text-stone-400">{saveError}</p>
        <Button
          onClick={() => {
            const managerName = user.displayName ?? user.email ?? '匿名经理'
            void loadFor(user.uid, managerName)
          }}
        >
          重试
        </Button>
      </main>
    )
  }

  if (!save) {
    return (
      <main className="flex min-h-screen items-center justify-center text-stone-400">
        正在拉取存档……
      </main>
    )
  }

  switch (page) {
    case 'home':
      return <HomePage />
    case 'recruit':
      return <RecruitPage />
    case 'collection':
      return <CollectionPage />
    case 'fighter-detail':
      return <FighterDetailPage />
    case 'battle-setup':
      return <BattleSetupPage />
    case 'battle':
      return <BattlePage />
    case 'calendar':
      return <CalendarPage />
    default:
      return <HomePage />
  }
}
