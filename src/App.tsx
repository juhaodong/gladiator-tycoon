import { lazy, Suspense, useEffect } from 'react'

import { Button } from './components/Button'
import { useI18n } from './hooks/useI18n'
import { ludusErrorText } from './i18n/glossary/ludus'
import { BattlePage } from './pages/BattlePage'
import { CalendarPage } from './pages/CalendarPage'
import { CodexPage } from './pages/CodexPage'
import { CollectionPage } from './pages/CollectionPage'
import { FighterDetailPage } from './pages/FighterDetailPage'
import { HomePage } from './pages/HomePage'
import { RecruitPage } from './pages/RecruitPage'
import { SignInPage } from './pages/SignInPage'
import { useAuthStore } from './store/auth'
import { useSaveStore } from './store/save'
import { useUIStore } from './store/ui'
import { useGraphicsStore } from './store/graphics'

// 屏幕外给每个斗士拍立绘（components/hero/bake.ts）；拉着 three.js，所以懒加载
const BustBakerHost = lazy(() => import('./components/hero/BustBakerHost'))

export default function App() {
  const user = useAuthStore((s) => s.user)
  const authLoading = useAuthStore((s) => s.loading)
  const initAuth = useAuthStore((s) => s.init)
  const loadFor = useSaveStore((s) => s.loadFor)
  const save = useSaveStore((s) => s.save)
  const saveLoading = useSaveStore((s) => s.loading)
  const saveError = useSaveStore((s) => s.error)
  const saveErrorCause = useSaveStore((s) => s.errorCause)
  const page = useUIStore((s) => s.page)
  const { t, locale, givenName } = useI18n()
  const webgl = useGraphicsStore((s) => s.webgl)

  useEffect(() => {
    return initAuth()
  }, [initAuth])

  useEffect(() => {
    if (user && !save && !saveLoading && !saveError) {
      const managerName = user.displayName ?? user.email ?? t('app.anonManager')
      void loadFor(user.uid, managerName)
    }
  }, [user, save, saveLoading, saveError, loadFor, t])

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
        <p className="mb-4 font-mono text-xs text-stone-400">
          {saveErrorCause ? ludusErrorText(locale, saveErrorCause, givenName) : saveError}
        </p>
        <Button
          onClick={() => {
            const managerName = user.displayName ?? user.email ?? t('app.anonManager')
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

  return (
    <>
      <PageView page={page} />
      {webgl && (
        <Suspense fallback={null}>
          <BustBakerHost />
        </Suspense>
      )}
    </>
  )
}

function PageView({ page }: { page: string }) {
  switch (page) {
    case 'home':
      return <HomePage />
    case 'recruit':
      return <RecruitPage />
    case 'collection':
      return <CollectionPage />
    case 'fighter-detail':
      return <FighterDetailPage />
    case 'battle':
      return <BattlePage />
    case 'calendar':
      return <CalendarPage />
    case 'codex':
      return <CodexPage />
    default:
      return <HomePage />
  }
}
