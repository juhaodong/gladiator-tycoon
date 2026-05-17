import { useEffect } from 'react'

import { BattlePage } from './pages/BattlePage'
import { BattleSetupPage } from './pages/BattleSetupPage'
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
  const page = useUIStore((s) => s.page)

  useEffect(() => {
    return initAuth()
  }, [initAuth])

  useEffect(() => {
    if (user && !save && !saveLoading) {
      const managerName = user.displayName ?? user.email ?? '匿名经理'
      void loadFor(user.uid, managerName)
    }
  }, [user, save, saveLoading, loadFor])

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center text-stone-400">
        加载中……
      </main>
    )
  }

  if (!user) return <SignInPage />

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
    default:
      return <HomePage />
  }
}
