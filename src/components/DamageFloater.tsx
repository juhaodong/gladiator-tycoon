// 网格上的浮字 —— 命中 / 闪避 / 格挡 / 伤害的临时视觉反馈。
// 上浮 + 渐隐动画通过 CSS keyframes 在 index.css 定义（damage-float）。

import type { Pos } from '../models/Battle'

export interface Floater {
  id: string
  pos: Pos
  text: string
  kind: 'damage' | 'miss' | 'dodge' | 'block' | 'skill' | 'heal'
}

const KIND_CLASS: Record<Floater['kind'], string> = {
  damage: 'text-blood-600 text-xl font-extrabold',
  miss: 'text-stone-400 text-base font-bold tracking-widest',
  dodge: 'text-indigo-300 text-base font-bold tracking-widest',
  block: 'text-bronze-400 text-base font-bold tracking-widest',
  skill: 'text-bronze-400 text-sm font-semibold',
  heal: 'text-emerald-400 text-xl font-bold',
}

const TILE = 28

interface Props {
  floaters: readonly Floater[]
}

export function DamageFloaterLayer({ floaters }: Props) {
  return (
    <>
      {floaters.map((f) => (
        <div
          key={f.id}
          className={`pointer-events-none absolute z-20 select-none animate-[damage-float_1400ms_ease-out_forwards] ${KIND_CLASS[f.kind]}`}
          style={{
            left: 4 + f.pos[0] * TILE + TILE / 2,
            top: 4 + f.pos[1] * TILE,
            transform: 'translate(-50%, -100%)',
            textShadow: '0 1px 0 rgba(0,0,0,0.85), 0 0 8px rgba(0,0,0,0.6)',
          }}
        >
          {f.text}
        </div>
      ))}
    </>
  )
}
