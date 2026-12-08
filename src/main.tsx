import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/noto-sans-sc'
import '@fontsource/barlow-condensed/700-italic.css'
import '@fontsource/barlow-condensed/800-italic.css'
import './index.css'
import { reloadOnce } from './lib/reload'
import { Root } from './Root.tsx'
import { watchIdFromPath } from './services/ShareService'

const isWorkshop = () => window.location.hash === '#workshop'
const isPortraits = () => window.location.hash === '#portraits'

const workshop = isWorkshop()
const portraits = isPortraits()
// 在游戏和工坊之间切换时整页重载，免得半初始化的 Firebase 留在内存里
window.addEventListener('hashchange', () => {
  if (isWorkshop() !== workshop || isPortraits() !== portraits) window.location.reload()
})

// 分包没下到（发版后旧页面要的文件已经不在了）：刷新一次拿新版
window.addEventListener('vite:preloadError', () => {
  reloadOnce()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root
      workshop={workshop}
      portraits={portraits}
      watchId={watchIdFromPath(window.location.pathname)}
    />
  </StrictMode>,
)
