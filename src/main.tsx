import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/noto-sans-sc'
import '@fontsource/barlow-condensed/700-italic.css'
import '@fontsource/barlow-condensed/800-italic.css'
import './index.css'
import { Root } from './Root.tsx'

const isWorkshop = () => window.location.hash === '#workshop'
const isPortraits = () => window.location.hash === '#portraits'

const workshop = isWorkshop()
const portraits = isPortraits()
// 在游戏和工坊之间切换时整页重载，免得半初始化的 Firebase 留在内存里
window.addEventListener('hashchange', () => {
  if (isWorkshop() !== workshop || isPortraits() !== portraits) window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root workshop={workshop} portraits={portraits} />
  </StrictMode>,
)
