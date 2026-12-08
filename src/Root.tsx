import { lazy, Suspense } from 'react'

// 地址栏 #workshop 打开模型工坊：不登录、不连 Firebase，手机上也能直接看模型。
// 两边各自按需加载 —— 进游戏不下载 three.js 工坊，进工坊不初始化 Firebase。
const App = lazy(() => import('./App.tsx'))
const WorkshopPage = lazy(() => import('./pages/WorkshopPage'))
// #portraits：立绘摄影棚，开发时拍 public/portraits/ 用
const PortraitStudio = lazy(() => import('./pages/PortraitStudio'))

export function Root({ workshop, portraits }: { workshop: boolean; portraits?: boolean }) {
  return (
    <Suspense fallback={null}>
      {portraits ? <PortraitStudio /> : workshop ? <WorkshopPage /> : <App />}
    </Suspense>
  )
}
