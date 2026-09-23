import { useEffect } from 'react'

import { Button } from './components/Button'
import { useI18n } from './hooks/useI18n'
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
  const saveError = useSaveStore((s) => s.error)
  const page = useUIStore((s) => s.page)
  const { t } = useI18n()
  const anonName = t('app.anonManager')

  useEffect(() => {
    return initAuth()
  }, [initAuth])

  useEffect(() => {
    if (user && !save && !saveLoading && !saveError) {
      const managerName = user.displayName ?? user.email ?? anonName
      void loadFor(user.uid, managerName)
    }
  }, [user, save, saveLoading, saveError, loadFor, anonName])

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center text-stone-400">
        {t('common.loading')}
      </main>
    )
  }

  if (!user) return <SignInPage />

  if (saveError && !save) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
        <p className="mb-2 text-blood-600">{t('app.saveLoadFailed')}</p>
        <p className="mb-4 font-mono text-xs text-stone-400">{saveError}</p>
        <Button
          onClick={() => {
            const managerName = user.displayName ?? user.email ?? anonName
            void loadFor(user.uid, managerName)
          }}
        >
          {t('common.retry')}
        </Button>
      </main>
    )
  }

  if (!save) {
    return (
      <main className="flex min-h-screen items-center justify-center text-stone-400">
        {t('app.loadingSave')}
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
