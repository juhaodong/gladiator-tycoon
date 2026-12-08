// 斗士卡：抽卡游戏那种横卡——左边 3D 立绘（按流派），右边名号、六维、技能。
// 稀有度决定外框和立绘后面的光。footer 给买卖按钮之类的留位置。

import type { ReactNode } from 'react'

import { getCulture } from '../data/cultures'
import { PROPERTY_NAMES } from '../data/properties'
import { WEAPONS } from '../data/weapons'
import { useI18n } from '../hooks/useI18n'
import type { Fighter } from '../models/Fighter'
import { usePortrait } from './hero/bake'
import { portraitOf } from '../domain/avatar/portrait'
import { bustStyle } from './hero/portrait'
import { SkillBadge, TalentBadge } from './SkillBadge'
import { rarityStyle } from './ui/rarity'
import { InjuryBadge } from './ui/Injury'
import { RarityBadge } from './ui/RarityBadge'

interface Props {
  fighter: Fighter
  onClick?: () => void
  compact?: boolean
  /** 卡片底部（价格、按钮） */
  footer?: ReactNode
  /** 压暗（卖掉了、不在场） */
  dim?: boolean
  /** 右上角额外的标记（「已售」章之类） */
  corner?: ReactNode
}

export function FighterCard({ fighter, onClick, compact = false, footer, dim, corner }: Props) {
  const weapon = WEAPONS[fighter.preferredWeapon]
  const pic = usePortrait({
    weapon: weapon.type,
    gender: fighter.gender,
    portrait: portraitOf(fighter),
  })
  const culture = getCulture(fighter.cultureName)
  const giftedSet = new Set(culture.giftedSkills)
  const i18n = useI18n()
  const { t } = i18n
  const st = rarityStyle(fighter.rare)
  const dead = fighter.status === 'dead'
  const hurt = fighter.status === 'injured'

  const Body = onClick ? 'button' : 'div'
  return (
    <div
      className={`cut-card group relative flex w-full overflow-hidden bg-gradient-to-br from-night-700/95 to-night-900/95 text-left ${hurt ? 'shadow-[inset_0_0_0_2px_var(--color-verm-500),0_0_18px_-4px_rgba(232,52,58,.7)]' : st.frame} ${
        dead || dim ? 'opacity-50 saturate-50' : ''
      }`}
    >
      {/* 立绘 */}
      <Body
        {...(onClick ? { type: 'button' as const, onClick } : {})}
        className={`relative w-[38%] shrink-0 overflow-hidden ${compact ? 'min-h-[150px]' : 'min-h-[230px]'}`}
      >
        <div
          className="absolute inset-0"
          style={{
            background: `radial-gradient(ellipse 70% 60% at 50% 35%, ${st.glow}, transparent 70%), linear-gradient(180deg, #1d3480, #0a1130)`,
          }}
        />
        <div className="absolute inset-0 bg-[repeating-linear-gradient(-60deg,transparent_0_14px,rgba(255,255,255,.04)_14px_16px)]" />
        <img
          src={pic.src}
          alt=""
          draggable={false}
          loading="lazy"
          style={bustStyle(weapon.type, 2, 0.28, pic.face)}
          className={`transition duration-300 ${onClick ? 'group-hover:brightness-110' : ''} ${
            dead ? 'grayscale' : hurt ? 'brightness-[.6] saturate-50' : ''
          }`}
        />
        {/* 受伤：立绘压一层红，脚下横一条「还要几天」 */}
        {hurt && (
          <div className="absolute inset-0 bg-gradient-to-t from-verm-700/70 via-verm-700/20 to-transparent" />
        )}
        <RarityBadge rare={fighter.rare} className="absolute left-2 top-2" />
        {hurt && <InjuryBadge fighter={fighter} className="absolute bottom-2 left-2" />}
      </Body>

      {/* 信息 */}
      <div className="flex min-w-0 flex-1 flex-col px-4 py-3">
        <Body
          {...(onClick ? { type: 'button' as const, onClick } : {})}
          className="block min-w-0 text-left"
        >
          <div className="truncate text-sm font-bold text-verm-300">
            {i18n.nicknameQuoted(fighter)}
          </div>
          <h3
            className={`truncate font-black leading-tight text-white ${dead ? 'line-through' : ''} ${
              compact ? 'text-lg' : 'text-2xl'
            }`}
          >
            {i18n.fullName(fighter)}
          </h3>
          <div className="mt-0.5 truncate text-xs text-ink-500">
            {i18n.culture(culture.name)} · {i18n.profession(fighter)} ·{' '}
            {i18n.gender(fighter.gender)}
          </div>
        </Body>

        {!compact && (
          <>
            <div className="mt-2.5 grid grid-cols-6 gap-1">
              {PROPERTY_NAMES.map((n, i) => (
                <div
                  key={n}
                  title={i18n.property(i)}
                  className="bg-cobalt-500/16 py-1 text-center shadow-[inset_0_2px_0_var(--color-cobalt-500)]"
                >
                  <div className="text-[12px] leading-none text-ink-500">
                    {i18n.locale === 'zh' ? i18n.property(i).slice(0, 1) : i18n.propertyShort(i)}
                  </div>
                  <div className="num text-lg leading-tight text-white">
                    {fighter.properties[i]}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-2 truncate text-xs text-ink-700">
              ⚔{' '}
              {t('fighter.weaponLine', {
                weapon: i18n.weapon(weapon.name),
                n: fighter.proficiencies[fighter.preferredWeapon],
              })}
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {fighter.skills.map((s) => (
                <SkillBadge key={s} name={s} gifted={giftedSet.has(s)} />
              ))}
            </div>

            {fighter.talents.length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-1">
                {fighter.talents.map((tal) => (
                  <TalentBadge key={tal} name={tal} />
                ))}
              </div>
            )}
          </>
        )}

        {footer && <div className="mt-auto pt-3">{footer}</div>}
      </div>
      {corner}
    </div>
  )
}
