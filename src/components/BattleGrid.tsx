import type { Pos } from '../models/Battle'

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
}

const TILE = 28 // px

export function BattleGrid({ width, height, fighters, walls, highlight }: Props) {
  return (
    <div
      className="relative inline-block rounded-md border border-stone-700 bg-stone-800 p-1"
      style={{
        width: width * TILE + 8,
        height: height * TILE + 8,
      }}
    >
      {/* 网格背景 */}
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

      {/* 斗士标记 */}
      {fighters.map((f) => {
        if (!f.alive) return null
        const cls = f.side === 'blue' ? 'bg-blue-800 text-blue-50' : 'bg-blood-700 text-parchment-100'
        const hpRatio = Math.max(0, f.hp / f.maxHp)
        return (
          <div
            key={f.id}
            title={`${f.name} ${f.hp}/${f.maxHp}`}
            className={`absolute flex items-center justify-center rounded-sm border border-stone-900 text-xs font-semibold transition-all duration-300 ${cls} ${
              f.surrendered ? 'opacity-40' : ''
            }`}
            style={{
              left: 4 + f.pos[0] * TILE,
              top: 4 + f.pos[1] * TILE,
              width: TILE - 2,
              height: TILE - 2,
            }}
          >
            {f.side === 'blue' ? 'B' : 'R'}
            <div
              className="absolute -bottom-1 left-0 h-0.5 bg-bronze-400"
              style={{ width: `${hpRatio * 100}%` }}
            />
          </div>
        )
      })}
    </div>
  )
}
