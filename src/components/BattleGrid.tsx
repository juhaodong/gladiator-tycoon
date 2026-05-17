import type { Pos } from '../models/Battle'
import { DamageFloaterLayer, type Floater } from './DamageFloater'

interface FighterMark {
  id: string
  name: string
  side: 'blue' | 'red'
  pos: Pos
  hp: number
  maxHp: number
  alive: boolean
  surrendered: boolean
}

interface Props {
  width: number
  height: number
  fighters: readonly FighterMark[]
  walls?: ReadonlySet<string>
  highlight?: { from: Pos; to: Pos } // 攻击连线
  activeFighterId?: string
  floaters?: readonly Floater[]
  /** 当前最新 damage / death 事件用于战场抖动 */
  shakeKey?: number
}

const TILE = 28 // px

export function BattleGrid({
  width,
  height,
  fighters,
  walls,
  highlight,
  activeFighterId,
  floaters,
  shakeKey,
}: Props) {
  return (
    <div
      key={shakeKey ?? 0}
      className="relative inline-block rounded-md border border-stone-700 bg-stone-800 p-1 will-change-transform animate-[screen-shake_200ms_ease-out]"
      style={{
        width: width * TILE + 8,
        height: height * TILE + 8,
      }}
    >
      <svg
        className="absolute top-1 left-1"
        width={width * TILE}
        height={height * TILE}
      >
        <defs>
          <pattern id="g" width={TILE} height={TILE} patternUnits="userSpaceOnUse">
            <path
              d={`M ${TILE} 0 L 0 0 0 ${TILE}`}
              fill="none"
              stroke="#3a342c"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width={width * TILE} height={height * TILE} fill="url(#g)" />
        {walls &&
          Array.from(walls).map((k) => {
            const [x, y] = k.split(',').map(Number)
            return (
              <rect
                key={k}
                x={x * TILE}
                y={y * TILE}
                width={TILE}
                height={TILE}
                fill="#1c1814"
              />
            )
          })}
        {highlight && (
          <line
            x1={highlight.from[0] * TILE + TILE / 2}
            y1={highlight.from[1] * TILE + TILE / 2}
            x2={highlight.to[0] * TILE + TILE / 2}
            y2={highlight.to[1] * TILE + TILE / 2}
            stroke="var(--color-blood-600)"
            strokeWidth="2"
            strokeDasharray="4,3"
          />
        )}
      </svg>

      {fighters.map((f) => {
        if (!f.alive && !f.surrendered) {
          // dead — show a faded X
          return (
            <div
              key={f.id}
              title={`${f.name} 阵亡`}
              className="absolute flex items-center justify-center text-stone-700 text-xs"
              style={{
                left: 4 + f.pos[0] * TILE,
                top: 4 + f.pos[1] * TILE,
                width: TILE - 2,
                height: TILE - 2,
              }}
            >
              ☠
            </div>
          )
        }
        const cls =
          f.side === 'blue' ? 'bg-blue-800 text-blue-50' : 'bg-blood-700 text-parchment-100'
        const hpRatio = Math.max(0, f.hp / f.maxHp)
        const active = f.id === activeFighterId
        return (
          <div
            key={f.id}
            title={`${f.name} ${Math.round(f.hp)}/${f.maxHp}`}
            className={`absolute flex items-center justify-center rounded-sm border text-xs font-semibold transition-all duration-300 ${cls} ${
              active
                ? 'border-bronze-400 ring-2 ring-bronze-400 z-10'
                : 'border-stone-900'
            } ${f.surrendered ? 'opacity-40' : ''}`}
            style={{
              left: 4 + f.pos[0] * TILE,
              top: 4 + f.pos[1] * TILE,
              width: TILE - 2,
              height: TILE - 2,
            }}
          >
            {f.surrendered ? '🏳' : f.side === 'blue' ? 'B' : 'R'}
            <div
              className="absolute -bottom-1 left-0 h-0.5 bg-bronze-400"
              style={{ width: `${hpRatio * 100}%` }}
            />
          </div>
        )
      })}
      {floaters && floaters.length > 0 && <DamageFloaterLayer floaters={floaters} />}
    </div>
  )
}
