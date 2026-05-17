// 战斗中的斗士状态卡。
// 左侧阵营色 accent + HP 条 + 属性条 + 武器熟练度条 + 技能按 timing 分组。

import { getCulture } from '../data/cultures'
import { PROPERTY_NAMES } from '../data/properties'
import { getRare } from '../data/rares'
import { getSkill, type SkillTiming } from '../data/skills'
import type { FighterMark } from '../hooks/useCombatSession'
import { SkillBadge } from './SkillBadge'

interface Props {
  fighter: FighterMark
  active?: boolean
}

const TIMING_ORDER: SkillTiming[] = [
  'Initial',
  'BeforeHit',
  'Hitted',
  'GetHitted',
  'Blocked',
  'GetBlocked',
  'NotHitted',
  'Dogded',
  'Moving',
  'Rest',
  'NearDeath',
]

const TIMING_SHORT: Record<SkillTiming, string> = {
  Initial: '开局',
  Rest: '休整',
  BeforeHit: '出招前',
  Hitted: '命中',
  GetHitted: '被命中',
  Blocked: '格挡',
  GetBlocked: '被格挡',
  NotHitted: '未命中',
  Dogded: '闪避',
  NearDeath: '濒死',
  Moving: '移动',
}

const TIMING_HUE: Record<SkillTiming, string> = {
  Initial: 'text-purple-300',
  BeforeHit: 'text-rose-300',
  Hitted: 'text-blood-600',
  GetHitted: 'text-blood-600',
  Blocked: 'text-bronze-400',
  GetBlocked: 'text-bronze-400',
  NotHitted: 'text-stone-400',
  Dogded: 'text-indigo-300',
  Moving: 'text-emerald-300',
  Rest: 'text-stone-300',
  NearDeath: 'text-amber-400',
}

const PROP_BARS_MAX = 40
const PROF_BARS_MAX = 60

export function FighterStatusCard({ fighter, active }: Props) {
  const rare = getRare(fighter.rare)
  const culture = (() => {
    try {
      return getCulture(fighter.cultureName)
    } catch {
      return null
    }
  })()
  const flavor = culture?.flavor
  const hpRatio = fighter.maxHp > 0 ? Math.max(0, fighter.hp / fighter.maxHp) : 0

  const sideAccent = fighter.side === 'blue' ? 'bg-blue-700' : 'bg-blood-700'
  const sideTint =
    fighter.side === 'blue'
      ? 'from-blue-950/40 via-stone-900/60 to-stone-900/80'
      : 'from-blood-950/40 via-stone-900/60 to-stone-900/80'

  const hpColor =
    hpRatio > 0.5
      ? 'bg-gradient-to-r from-bronze-600 to-bronze-400'
      : hpRatio > 0.2
        ? 'bg-gradient-to-r from-bronze-400 to-yellow-400'
        : 'bg-gradient-to-r from-blood-700 to-blood-600'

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

  // 找属性最高项做★标
  let maxPropIdx = 0
  for (let i = 1; i < fighter.properties.length; i++) {
    if (fighter.properties[i] > fighter.properties[maxPropIdx]) maxPropIdx = i
  }

  // 技能按 timing 分组
  const skillsByTiming = new Map<SkillTiming, string[]>()
  for (const s of fighter.skills) {
    try {
      const def = getSkill(s)
      const arr = skillsByTiming.get(def.timing) ?? []
      arr.push(s)
      skillsByTiming.set(def.timing, arr)
    } catch {
      // ignore unknown
    }
  }
  const orderedTimings = TIMING_ORDER.filter((t) => skillsByTiming.has(t))

  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-stone-700 bg-gradient-to-br ${sideTint} transition ${
        active && !dead && !surrendered
          ? 'ring-2 ring-bronze-400 shadow-lg shadow-bronze-600/30'
          : ''
      } ${dead ? 'opacity-50' : ''}`}
    >
      {/* 左侧阵营色条 */}
      <div className={`absolute inset-y-0 left-0 w-1.5 ${sideAccent}`} />

      <div className="py-3 pr-3 pl-4">
        {/* 头部 */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate font-serif text-lg font-bold tracking-wide text-stone-100">
              {fighter.name}
            </h3>
            <div className="flex items-center gap-1.5 text-[10px] text-stone-500">
              <span className="text-stone-300">{fighter.cultureName}</span>
              {flavor && (
                <span className="truncate italic text-stone-600">「{flavor}」</span>
              )}
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-0.5">
            <span className={`text-[10px] font-medium ${rare.colorClass}`}>
              {rare.type}
            </span>
            {stateBadges.map((b) => (
              <span key={b.text} className={`text-[10px] font-medium ${b.cls}`}>
                {b.text}
              </span>
            ))}
          </div>
        </div>

        {/* HP 条 */}
        <div className="relative mt-2 h-5 overflow-hidden rounded-sm border border-stone-700 bg-stone-950">
          <div
            className={`absolute inset-y-0 left-0 transition-all duration-300 ${hpColor}`}
            style={{ width: `${hpRatio * 100}%` }}
          />
          <div className="relative flex h-full items-center justify-between px-2 text-[11px] font-bold tabular-nums text-parchment-50">
            <span className="opacity-70">HP</span>
            <span>
              {Math.round(fighter.hp)} / {fighter.maxHp}
            </span>
          </div>
        </div>

        <div className="mt-1 flex justify-between text-[10px] text-stone-500">
          <span>
            ▸ 位置 ({fighter.pos[0]}, {fighter.pos[1]})
          </span>
          {fighter.combo > 0 && (
            <span className="font-medium text-bronze-400">⚡ 连击 ×{fighter.combo}</span>
          )}
        </div>

        {/* 属性条 */}
        <div className="mt-3">
          <div className="mb-1 text-[10px] uppercase tracking-[0.15em] text-stone-500">
            属性
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
            {PROPERTY_NAMES.map((name, i) => {
              const val = fighter.properties[i]
              const ratio = Math.min(1, val / PROP_BARS_MAX)
              const isMax = i === maxPropIdx
              return (
                <div key={name} className="flex items-center gap-1.5 text-[10px]">
                  <span className="w-4 shrink-0 text-stone-400">{name[0]}</span>
                  <div className="relative h-1.5 flex-1 overflow-hidden rounded-sm bg-stone-900">
                    <div
                      className={`absolute inset-y-0 left-0 ${
                        isMax ? 'bg-bronze-400' : 'bg-stone-500'
                      }`}
                      style={{ width: `${ratio * 100}%` }}
                    />
                  </div>
                  <span
                    className={`w-7 shrink-0 text-right tabular-nums ${
                      isMax ? 'font-medium text-bronze-400' : 'text-stone-300'
                    }`}
                  >
                    {val}
                    {isMax && '★'}
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* 武器 */}
        <div className="mt-3 space-y-1.5">
          <div className="text-[10px] uppercase tracking-[0.15em] text-stone-500">
            装备
          </div>
          <WeaponLine name={fighter.weaponName} prof={fighter.mainWeaponProf} primary />
          {fighter.secondWeaponName && fighter.secondWeaponProf !== undefined && (
            <WeaponLine
              name={fighter.secondWeaponName}
              prof={fighter.secondWeaponProf}
              primary={false}
            />
          )}
        </div>

        {/* 技能按 timing 分组 */}
        {fighter.skills.length > 0 && (
          <div className="mt-3">
            <div className="mb-1 text-[10px] uppercase tracking-[0.15em] text-stone-500">
              技能 · {fighter.skills.length}
            </div>
            <div className="space-y-1">
              {orderedTimings.map((t) => (
                <div key={t} className="flex items-start gap-1.5 text-[10px]">
                  <span
                    className={`mt-0.5 inline-block w-12 shrink-0 rounded-sm bg-stone-900/70 px-1 py-0.5 text-center text-[9px] tracking-wider ${TIMING_HUE[t]}`}
                  >
                    {TIMING_SHORT[t]}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {skillsByTiming.get(t)!.map((s) => (
                      <SkillBadge key={s} name={s} gifted={giftedSet.has(s)} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function WeaponLine({
  name,
  prof,
  primary,
}: {
  name: string
  prof: number
  primary: boolean
}) {
  const ratio = Math.min(1, prof / PROF_BARS_MAX)
  const accent = primary
    ? 'bg-gradient-to-r from-bronze-600 to-bronze-400'
    : 'bg-stone-500'
  return (
    <div className="flex items-center gap-2 text-[11px]">
      <span
        className={`flex w-20 shrink-0 items-baseline gap-1 ${
          primary ? 'text-bronze-400' : 'text-stone-400'
        }`}
      >
        <span className="text-xs">{primary ? '⚔' : '◇'}</span>
        <span className={primary ? 'font-medium' : ''}>{name}</span>
      </span>
      <div className="relative h-2 flex-1 overflow-hidden rounded-sm bg-stone-900">
        <div
          className={`absolute inset-y-0 left-0 ${accent}`}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      <span
        className={`w-10 shrink-0 text-right text-[10px] tabular-nums ${
          primary ? 'text-bronze-400' : 'text-stone-400'
        }`}
      >
        熟 {prof}
      </span>
    </div>
  )
}
