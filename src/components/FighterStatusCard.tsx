// 战斗中的斗士状态卡 —— HP / 武器 / combo / 状态 + 完整档案（属性 / 武器熟练度 / 技能）。

import { PROPERTY_NAMES } from '../data/properties'
import { getRare } from '../data/rares'
import type { FighterMark } from '../hooks/useCombatSession'
import { SkillBadge } from './SkillBadge'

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
  const giftedSet = new Set(fighter.giftedSkills)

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
        active && !dead && !surrendered
          ? 'ring-2 ring-bronze-400 shadow-lg shadow-bronze-600/20'
          : ''
      } ${dead ? 'opacity-50' : ''}`}
    >
      {/* ── 头部 ── */}
      <div className="flex items-center gap-2">
        <span className={`shrink-0 rounded-sm px-1.5 py-0.5 text-[10px] font-medium ${sideTag}`}>
          {fighter.side === 'blue' ? '蓝' : '红'}
        </span>
        <span className="flex-1 truncate font-serif text-sm font-semibold text-stone-100">
          {fighter.name}
        </span>
        <span className={`shrink-0 text-[10px] ${rare.colorClass}`}>{rare.type}</span>
      </div>

      <div className="mt-0.5 flex items-center gap-2 text-[10px] text-stone-500">
        <span>{fighter.cultureName}</span>
        {stateBadges.map((b) => (
          <span key={b.text} className={`ml-auto ${b.cls}`}>
            {b.text}
          </span>
        ))}
      </div>

      {/* ── HP 条 ── */}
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
          <span className="font-medium text-bronze-400">连击 ×{fighter.combo}</span>
        )}
      </div>

      {/* ── 属性 ── */}
      <div className="mt-2 grid grid-cols-6 gap-0.5 rounded-sm bg-stone-900/60 p-1.5">
        {PROPERTY_NAMES.map((label, i) => (
          <div key={label} className="text-center">
            <div className="text-[9px] text-stone-500">{label[0]}</div>
            <div className="font-serif text-xs text-stone-200 tabular-nums">
              {fighter.properties[i]}
            </div>
          </div>
        ))}
      </div>

      {/* ── 武器 ── */}
      <div className="mt-2 space-y-0.5 text-[11px]">
        <div className="flex items-center justify-between">
          <span className="text-stone-400">
            ⚔ <span className="text-stone-200">{fighter.weaponName}</span>
            <span className="ml-1 text-stone-500">(熟 {fighter.mainWeaponProf})</span>
          </span>
        </div>
        {fighter.secondWeaponName && (
          <div className="flex items-center justify-between">
            <span className="text-stone-500">
              · 副 <span className="text-stone-300">{fighter.secondWeaponName}</span>
              <span className="ml-1">(熟 {fighter.secondWeaponProf})</span>
            </span>
          </div>
        )}
      </div>

      {/* ── 技能 ── */}
      {fighter.skills.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {fighter.skills.map((s) => (
            <SkillBadge key={s} name={s} gifted={giftedSet.has(s)} />
          ))}
        </div>
      )}
    </div>
  )
}
