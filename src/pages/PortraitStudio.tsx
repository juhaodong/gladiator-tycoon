// 立绘摄影棚（#portraits，开发用）：透明底拍一个流派的亮相，截图脚本存进 public/portraits/。
//   /?gear=thraex&team=blue&framing=bust#portraits
//   &live=1 = 带动画（截图脚本用 window.__heroT 钉时间）
//   &sex=f|m 换底模；&skin=%23c08d63&hair=%23221a14 = 用斗士肖像里的肤色、发色（见 hero/look.ts）
import { useEffect } from 'react'

import { HeroStage, type HeroFraming } from '../components/hero/HeroStage'
import { skinTint } from '../components/hero/look'
import type { VrmGear } from '../scene/vrm/pose'

export default function PortraitStudio() {
  // 透明底：盖掉 index.css 给 body 的底色
  useEffect(() => {
    document.body.style.background = 'transparent'
  }, [])
  const q = new URLSearchParams(window.location.search)
  const gear = (q.get('gear') ?? 'murmillo') as VrmGear
  const team = q.get('team') === 'red' ? 'red' : 'blue'
  const framing = (q.get('framing') ?? 'full') as HeroFraming
  const w = Number(q.get('w') ?? (framing === 'full' ? 640 : 480))
  const h = Number(q.get('h') ?? (framing === 'full' ? 900 : 560))
  return (
    <div style={{ width: w, height: h }}>
      <HeroStage
        gear={gear}
        team={team}
        framing={framing}
        still={q.get('live') !== '1'}
        turn={q.has('turn') ? Number(q.get('turn')) : undefined}
        female={q.has('sex') ? q.get('sex') === 'f' : undefined}
        look={
          q.has('skin')
            ? { skin: skinTint(q.get('skin')!), hair: q.get('hair') ?? '#221a14' }
            : undefined
        }
        over={{
          idle: q.get('idle') ?? undefined,
          moves: q.has('moves') ? q.get('moves')!.split(',').filter(Boolean) : undefined,
        }}
      />
    </div>
  )
}
