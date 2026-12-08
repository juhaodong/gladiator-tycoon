// 战斗中的斗士状态卡（紧凑版，适合 ~320px 侧栏宽度）。
// 左侧阵营色 accent + HP 条 + 6 列属性柱 + 武器熟练度条 + 技能 timing 分组。

import { PROPERTY_NAMES } from '../data/properties'
import { getRare } from '../data/rares'
import { getSkill, type SkillTiming } from '../data/skills'
import { WEAPONS } from '../data/weapons'
import type { FighterMark } from '../hooks/useCombatSession'
import { useI18n } from '../hooks/useI18n'
import { FighterAvatar } from './FighterAvatar'
import { SkillBadge } from './SkillBadge'

interface Props {
  fighter: FighterMark
  active?: boolean
  expanded?: boolean
  onToggle?: () => void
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

const TIMING_HUE: Record<SkillTiming, string> = {
  Initial: 'text-purple-300 border-purple-400/40',
  BeforeHit: 'text-rose-300 border-rose-400/40',
  Hitted: 'text-blood-600 border-blood-700/60',
  GetHitted: 'text-blood-600 border-blood-700/60',
  Blocked: 'text-bronze-400 border-bronze-600/40',
  GetBlocked: 'text-bronze-400 border-bronze-600/40',
  NotHitted: 'text-stone-400 border-stone-700/60',
  Dogded: 'text-indigo-300 border-indigo-400/40',
  Moving: 'text-emerald-300 border-emerald-400/40',
  Rest: 'text-stone-300 border-stone-600/40',
  NearDeath: 'text-amber-400 border-amber-600/50',
}

const PROP_BARS_MAX = 40
const PROF_BARS_MAX = 60

export function FighterStatusCard({ fighter, active, expanded = true, onToggle }: Props) {
  const i18n = useI18n()
  const { t } = i18n
  const rare = getRare(fighter.rare)
  const flavor = i18n.cultureFlavor(fighter.cultureName) || undefined
  const name = i18n.givenName(fighter.name)
  const hpRatio = fighter.maxHp > 0 ? Math.max(0, fighter.hp / fighter.maxHp) : 0

  const sideAccent = fighter.side === 'blue' ? 'bg-blue-700' : 'bg-blood-700'
  const sideTint =
    fighter.side === 'blue'
      ? 'from-blue-950/50 via-stone-900/70 to-stone-900/90'
      : 'from-blood-950/50 via-stone-900/70 to-stone-900/90'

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
  if (dead)
    stateBadges.push({ text: t('battle.state.dead'), cls: 'text-blood-600 border-blood-700' })
  else if (surrendered)
    stateBadges.push({
      text: t('battle.state.surrendered'),
      cls: 'text-stone-400 border-stone-600',
    })
  if (!dead && !surrendered) {
    if (fighter.stun)
      stateBadges.push({
        text: t('battle.state.stunned'),
        cls: 'text-yellow-500 border-yellow-600',
      })
    if (fighter.skip)
      stateBadges.push({
        text: t('battle.state.offBalance'),
        cls: 'text-yellow-500 border-yellow-600',
      })
  }

  let maxPropIdx = 0
  for (let i = 1; i < fighter.properties.length; i++) {
    if (fighter.properties[i] > fighter.properties[maxPropIdx]) maxPropIdx = i
  }

  const skillsByTiming = new Map<SkillTiming, string[]>()
  for (const s of fighter.skills) {
    try {
      const def = getSkill(s)
      const arr = skillsByTiming.get(def.timing) ?? []
      arr.push(s)
      skillsByTiming.set(def.timing, arr)
    } catch {
      // ignore
    }
  }
  const orderedTimings = TIMING_ORDER.filter((t) => skillsByTiming.has(t))

  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-stone-700 bg-gradient-to-br ${sideTint} transition ${
        active && !dead && !surrendered
          ? 'ring-2 ring-bronze-400 shadow-xl shadow-bronze-600/30'
          : 'shadow-md shadow-black/30'
      } ${dead ? 'opacity-50' : ''}`}
    >
      {/* 左侧阵营色条 */}
      <div className={`absolute inset-y-0 left-0 w-1.5 ${sideAccent}`} />

      <div className={`${expanded ? 'space-y-3' : 'space-y-2'} py-3 pr-3 pl-4`}>
        {/* 头部 — 整块可点击 toggle 展开 */}
        <button
          type="button"
          onClick={onToggle}
          disabled={!onToggle}
          className="-mx-1 flex w-[calc(100%+0.5rem)] items-start justify-between gap-2 rounded-sm px-1 text-left transition disabled:cursor-default hover:enabled:bg-stone-800/40"
        >
          <div className="flex min-w-0 items-center gap-2">
            <FighterAvatar
              portrait={fighter.portrait}
              label={name}
              size={expanded ? 44 : 32}
              dead={!fighter.alive}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {onToggle && (
                  <span className="text-ink-500 text-[12px]">{expanded ? '▾' : '▸'}</span>
                )}
                <h3 className="truncate font-serif text-lg leading-tight font-bold tracking-wide text-stone-100">
                  {name}
                </h3>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[12px]">
                <span className="text-stone-300">{i18n.culture(fighter.cultureName)}</span>
                {flavor && (
                  <span className="truncate italic text-ink-500">
                    {t('battleLog.quote', { text: flavor })}
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-0.5">
            <span className={`text-[12px] font-medium ${rare.colorClass}`}>
              {i18n.rare(rare.type)}
            </span>
            {stateBadges.map((b) => (
              <span
                key={b.text}
                className={`rounded-sm border px-1 text-[11px] font-medium ${b.cls}`}
              >
                {b.text}
              </span>
            ))}
          </div>
        </button>

        {/* HP 条 */}
        <div className="space-y-1">
          <div className="relative h-5 overflow-hidden rounded-sm border border-stone-700 bg-stone-950">
            <div
              className={`absolute inset-y-0 left-0 transition-all duration-300 ${hpColor}`}
              style={{ width: `${hpRatio * 100}%` }}
            />
            <div className="relative flex h-full items-center justify-between px-2 text-[13px] font-bold tabular-nums text-parchment-50">
              <span className="opacity-70 drop-shadow-[0_1px_0_rgba(0,0,0,0.7)]">HP</span>
              <span className="drop-shadow-[0_1px_0_rgba(0,0,0,0.7)]">
                {Math.round(fighter.hp)} / {fighter.maxHp}
              </span>
            </div>
          </div>

          {/* 体力条 */}
          <div className="relative h-3 overflow-hidden rounded-sm border border-stone-800 bg-stone-950">
            <div
              className="absolute inset-y-0 left-0 bg-gradient-to-r from-emerald-700 to-emerald-500 transition-all duration-300"
              style={{
                width: `${
                  fighter.maxSt > 0 ? Math.max(0, Math.min(1, fighter.st / fighter.maxSt)) * 100 : 0
                }%`,
              }}
            />
            <div className="relative flex h-full items-center justify-between px-2 text-[11px] font-medium tabular-nums text-parchment-100">
              <span className="opacity-80 drop-shadow-[0_1px_0_rgba(0,0,0,0.7)]">ST</span>
              <span className="drop-shadow-[0_1px_0_rgba(0,0,0,0.7)]">
                {Math.round(fighter.st)} / {fighter.maxSt}
              </span>
            </div>
          </div>

          <div className="flex justify-between text-[12px] text-ink-500">
            <span>
              ▸ ({fighter.pos[0]}, {fighter.pos[1]})
            </span>
            {fighter.combo > 0 && (
              <span className="font-medium text-bronze-400">⚡ ×{fighter.combo}</span>
            )}
          </div>
        </div>

        {/* 折叠模式下显示主武器小标签 */}
        {!expanded && (
          <div className="flex items-center justify-between text-[12px]">
            <span className="text-bronze-400">⚔ {i18n.weapon(fighter.weaponName)}</span>
            <span className="text-ink-500">
              {t('battle.card.prof', { n: fighter.mainWeaponProf })}
            </span>
          </div>
        )}

        {/* 属性 6 列柱 */}
        {expanded && (
          <div>
            <div className="mb-1 text-[12px] tracking-[0.15em] text-ink-500 uppercase">
              {t('battle.card.attributes')}
            </div>
            <div className="grid grid-cols-6 gap-1">
              {PROPERTY_NAMES.map((propName, i) => {
                const val = fighter.properties[i]
                const ratio = Math.min(1, val / PROP_BARS_MAX)
                const isMax = i === maxPropIdx
                return (
                  <div
                    key={propName}
                    className={`relative aspect-[2/3] overflow-hidden rounded-sm border bg-stone-950/70 ${
                      isMax ? 'border-bronze-400/70' : 'border-stone-700/60'
                    }`}
                  >
                    <div
                      className={`absolute right-0 bottom-0 left-0 transition-all ${
                        isMax
                          ? 'bg-gradient-to-t from-bronze-500 to-bronze-400/40'
                          : 'bg-gradient-to-t from-stone-500/60 to-stone-500/10'
                      }`}
                      style={{ height: `${ratio * 100}%` }}
                    />
                    <div className="relative flex h-full flex-col items-center justify-between py-1">
                      <span
                        className={`text-[11px] tracking-wider ${
                          isMax ? 'text-bronze-400' : 'text-stone-400'
                        }`}
                      >
                        {i18n.propertyShort(i)}
                      </span>
                      <span
                        className={`font-serif text-sm leading-none font-bold tabular-nums ${
                          isMax ? 'text-bronze-300' : 'text-stone-100'
                        }`}
                      >
                        {val}
                      </span>
                    </div>
                    {isMax && (
                      <span className="absolute top-0 right-0.5 text-[11px] text-bronze-400">
                        ★
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* 武器 */}
        {expanded && (
          <div>
            <div className="mb-1 text-[12px] tracking-[0.15em] text-ink-500 uppercase">
              {t('battle.card.gear')}
            </div>
            <div className="space-y-1">
              <WeaponLine
                name={fighter.weaponName}
                prof={fighter.mainWeaponProf}
                primary
                ammo={fighter.mainWeaponAmmo}
                shieldHp={fighter.mainWeaponShieldHp}
              />
              {fighter.secondWeaponName && fighter.secondWeaponProf !== undefined && (
                <WeaponLine
                  name={fighter.secondWeaponName}
                  prof={fighter.secondWeaponProf}
                  primary={false}
                />
              )}
            </div>
          </div>
        )}

        {/* 技能 by timing */}
        {expanded && fighter.skills.length > 0 && (
          <div>
            <div className="mb-1 text-[12px] tracking-[0.15em] text-ink-500 uppercase">
              {t('battle.card.skills', { n: fighter.skills.length })}
            </div>
            <div className="space-y-1">
              {orderedTimings.map((t) => (
                <div key={t} className="flex flex-wrap items-center gap-1">
                  <span
                    className={`shrink-0 rounded-sm border bg-stone-950/60 px-1 py-0.5 text-[11px] tracking-wider ${TIMING_HUE[t]}`}
                  >
                    {i18n.timingShort(t)}
                  </span>
                  {skillsByTiming.get(t)!.map((s) => (
                    <SkillBadge key={s} name={s} gifted={giftedSet.has(s)} />
                  ))}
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
  ammo,
  shieldHp,
}: {
  name: string
  prof: number
  primary: boolean
  ammo?: number
  shieldHp?: number
}) {
  const i18n = useI18n()
  const ratio = Math.min(1, prof / PROF_BARS_MAX)
  const accent = primary ? 'bg-gradient-to-r from-bronze-600 to-bronze-400' : 'bg-stone-500/70'

  const def = WEAPONS.find((w) => w.name === name)
  const ammoMax = def?.count
  // 盾在左臂上，和右手的兵器同时在手；耐久上限按盾牌本身
  const shieldHpMax = WEAPONS.find((w) => w.grip === 'off')?.hp
  const showAmmo = primary && ammo !== undefined && ammoMax !== undefined
  const showShieldHp = primary && shieldHp !== undefined && shieldHpMax !== undefined

  return (
    <div className="space-y-0.5">
      <div className="flex items-center gap-2 text-[13px]">
        <span
          className={`flex w-16 shrink-0 items-baseline gap-1 ${
            primary ? 'text-bronze-400' : 'text-stone-400'
          }`}
        >
          <span className="text-xs">{primary ? '⚔' : '◇'}</span>
          <span className={`truncate ${primary ? 'font-medium' : ''}`}>{i18n.weapon(name)}</span>
        </span>
        <div className="relative h-2 flex-1 overflow-hidden rounded-sm bg-stone-900">
          <div
            className={`absolute inset-y-0 left-0 ${accent}`}
            style={{ width: `${ratio * 100}%` }}
          />
        </div>
        <span
          className={`w-9 shrink-0 text-right text-[12px] tabular-nums ${
            primary ? 'text-bronze-400' : 'text-stone-400'
          }`}
        >
          {i18n.t('battle.card.prof', { n: prof })}
        </span>
      </div>

      {showAmmo && (
        <ConsumableLine
          label={i18n.t('battle.card.ammo')}
          current={ammo}
          max={ammoMax}
          color="bg-gradient-to-r from-amber-700 to-amber-400"
          lowColor="bg-blood-600"
        />
      )}
      {showShieldHp && (
        <ConsumableLine
          label={i18n.t('battle.card.shield')}
          current={shieldHp}
          max={shieldHpMax}
          color="bg-gradient-to-r from-sky-700 to-sky-400"
          lowColor="bg-blood-600"
        />
      )}
    </div>
  )
}

function ConsumableLine({
  label,
  current,
  max,
  color,
  lowColor,
}: {
  label: string
  current: number
  max: number
  color: string
  lowColor: string
}) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, current / max)) : 0
  const critical = ratio <= 0.2
  return (
    <div className="flex items-center gap-2 pl-3 text-[12px]">
      <span className="w-12 shrink-0 text-ink-500">
        <span className="text-stone-600">↳</span> {label}
      </span>
      <div className="relative h-1.5 flex-1 overflow-hidden rounded-sm bg-stone-900">
        <div
          className={`absolute inset-y-0 left-0 ${critical ? lowColor : color}`}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      <span
        className={`w-12 shrink-0 text-right tabular-nums ${
          critical ? 'text-blood-600 font-medium' : 'text-stone-400'
        }`}
      >
        {current} / {max}
      </span>
    </div>
  )
}
