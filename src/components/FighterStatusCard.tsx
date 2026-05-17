// 战斗中的斗士状态卡 —— HP / 武器 / combo / 状态标志。

import { getRare } from '../data/rares'
import type { FighterMark } from '../hooks/useCombatSession'

interface Props {
  fighter: FighterMark
  active?: boolean
}

export function FighterStatusCard({ fighter, active }: Props) {
  const rare = getRare(fighter.rare)
  const hpRatio = fighter.maxHp > 0 ? Math.max(0, fighter.hp / fighter.maxHp) : 0

  const sideBorder = fighter.side === 'blue' ? 'border-blue-800/70' : 'border-blood-700/70'
  const sideTag =
    fighter.side === 'blue'
      ? 'bg-blue-800 text-blue-100'
      : 'bg-blood-700 text-parchment-100'

  const hpColor =
    hpRatio > 0.5
      ? 'bg-bronze-600'
      : hpRatio > 0.2
        ? 'bg-bronze-400'
        : 'bg-blood-600'

  const dead = !fighter.alive
  const surrendered = fighter.surrendered

  const stateBadges: { text: string; cls: string }[] = []
  if (dead) stateBadges.push({ text: '阵亡', cls: 'text-blood-600' })
  else if (surrendered) stateBadges.push({ text: '投降', cls: 'text-stone-400' })
  if (!dead && !surrendered) {
    if (fighter.stun) stateBadges.push({ text: '击倒', cls: 'text-yellow-500' })
    if (fighter.skip) stateBadges.push({ text: '失衡', cls: 'text-yellow-500' })
  }

  return (
    <div
      className={`rounded-md border bg-stone-800/60 p-3 transition ${sideBorder} ${
        active && !dead && !surrendered ? 'ring-2 ring-bronze-400 shadow-lg shadow-bronze-600/20' : ''
      } ${dead ? 'opacity-50' : ''}`}
    >
      <div className="flex items-center gap-2">
        <span className={`shrink-0 rounded-sm px-1.5 py-0.5 text-[10px] font-medium ${sideTag}`}>
          {fighter.side === 'blue' ? '蓝' : '红'}
        </span>
        <span className="flex-1 truncate font-serif text-sm font-semibold text-stone-100">
          {fighter.name}
        </span>
        <span className={`shrink-0 text-[10px] ${rare.colorClass}`}>{rare.type}</span>
      </div>

      <div className="mt-1 flex items-center gap-2 text-[10px] text-stone-500">
        <span>{fighter.cultureName}</span>
        <span>·</span>
        <span>⚔ {fighter.weaponName}</span>
        {stateBadges.map((b) => (
          <span key={b.text} className={`ml-auto ${b.cls}`}>
            {b.text}
          </span>
        ))}
      </div>

      <div className="mt-2 relative h-3.5 overflow-hidden rounded-sm bg-stone-950">
        <div
          className={`absolute inset-y-0 left-0 transition-all duration-300 ${hpColor}`}
          style={{ width: `${hpRatio * 100}%` }}
        />
        <div className="relative flex h-full items-center justify-center text-[10px] font-medium text-parchment-50 tabular-nums">
          {Math.round(fighter.hp)} / {fighter.maxHp}
        </div>
      </div>

      <div className="mt-1 flex items-center justify-between text-[10px]">
        <span className="text-stone-500">
          位置 ({fighter.pos[0]},{fighter.pos[1]})
        </span>
        {fighter.combo > 0 && (
          <span className="text-bronze-400 font-medium">连击 ×{fighter.combo}</span>
        )}
      </div>
    </div>
  )
}
