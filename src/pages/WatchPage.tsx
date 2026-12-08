// 别人分享来的一场战斗：/watch/<id>。不登录、不读存档，取回事件流就交给战斗页去演。

import { lazy, Suspense, useEffect, useState } from 'react'

import { useI18n } from '../hooks/useI18n'
import { shareService } from '../services'
import { useGraphicsStore } from '../store/graphics'
import { useSaveStore } from '../store/save'
import { BattlePage } from './BattlePage'

// 头像要靠它在屏幕外拍立绘（同 App.tsx）
const BustBakerHost = lazy(() => import('../components/hero/BustBakerHost'))

type State = 'loading' | 'ready' | 'missing' | 'failed'

export default function WatchPage({ id }: { id: string }) {
  const { t } = useI18n()
  const watchShared = useSaveStore((s) => s.watchShared)
  const webgl = useGraphicsStore((s) => s.webgl)
  const [state, setState] = useState<State>('loading')

  useEffect(() => {
    let live = true
    shareService.load(id).then(
      (shared) => {
        if (!live) return
        if (!shared) return setState('missing')
        watchShared(shared, id)
        setState('ready')
      },
      () => live && setState('failed'),
    )
    return () => {
      live = false
    }
  }, [id, watchShared])

  if (state !== 'ready') {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center text-stone-300">
        <p>
          {state === 'loading'
            ? t('battle.watchLoading')
            : state === 'missing'
              ? t('battle.watchNotFound')
              : t('battle.watchFailed')}
        </p>
        {state !== 'loading' && (
          <a
            href="/"
            className="cut btn-gold-ghost px-5 py-2 text-sm font-bold tracking-widest [--cut:8px]"
          >
            {t('battle.watchPlay')}
          </a>
        )}
      </main>
    )
  }

  return (
    <>
      <BattlePage />
      {webgl && (
        <Suspense fallback={null}>
          <BustBakerHost />
        </Suspense>
      )}
    </>
  )
}
