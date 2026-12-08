import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { Root } from './Root.tsx'

const isWorkshop = () => window.location.hash === '#workshop'

const workshop = isWorkshop()
// 在游戏和工坊之间切换时整页重载，免得半初始化的 Firebase 留在内存里
window.addEventListener('hashchange', () => {
  if (isWorkshop() !== workshop) window.location.reload()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root workshop={workshop} />
  </StrictMode>,
)
