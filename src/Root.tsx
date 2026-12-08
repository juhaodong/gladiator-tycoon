import { Component, lazy, type ReactNode, Suspense } from 'react'

import { useI18n } from './hooks/useI18n'
import { reloadOnce } from './lib/reload'

// 地址栏 #workshop 打开模型工坊：不登录、不连 Firebase，手机上也能直接看模型。
// 两边各自按需加载 —— 进游戏不下载 three.js 工坊，进工坊不初始化 Firebase。
const App = lazy(() => import('./App.tsx'))
const WorkshopPage = lazy(() => import('./pages/WorkshopPage'))
// #portraits：立绘摄影棚，开发时拍 public/portraits/ 用
const PortraitStudio = lazy(() => import('./pages/PortraitStudio'))
// /watch/<id>：别人分享来的一场战斗，不用登录
const WatchPage = lazy(() => import('./pages/WatchPage'))

function Loading() {
  const { t } = useI18n()
  return (
    <main className="flex min-h-screen items-center justify-center text-stone-400">
      {t('common.loading')}
    </main>
  )
}

function Crashed({ detail }: { detail: string }) {
  const { t } = useI18n()
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-stone-200">{t('app.crashed')}</p>
      <p className="text-sm text-stone-400">{t('app.crashedHint')}</p>
      <button
        type="button"
        className="mt-2 border border-stone-400 px-5 py-2 text-stone-100"
        onClick={() => window.location.reload()}
      >
        {t('app.reload')}
      </button>
      <p className="mt-2 font-mono text-xs break-all text-stone-500">{detail}</p>
    </main>
  )
}

/**
 * 整页兜底：以前任何一处渲染出错或分包没下到，页面就只剩背景（12-08 正式站「卡住」）。
 * 发版后旧页面去要已经换了名字的分包是最常见的原因 —— 先自动刷新一次，还不行再把话说清楚。
 */
class Boundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state = { error: null as string | null }
  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e.message : String(e) }
  }
  componentDidCatch() {
    reloadOnce()
  }
  render() {
    return this.state.error === null ? this.props.children : <Crashed detail={this.state.error} />
  }
}

export function Root({
  workshop,
  portraits,
  watchId,
}: {
  workshop: boolean
  portraits?: boolean
  watchId?: string | null
}) {
  return (
    <Boundary>
      <Suspense fallback={<Loading />}>
        {portraits ? (
          <PortraitStudio />
        ) : workshop ? (
          <WorkshopPage />
        ) : watchId ? (
          <WatchPage id={watchId} />
        ) : (
          <App />
        )}
      </Suspense>
    </Boundary>
  )
}
