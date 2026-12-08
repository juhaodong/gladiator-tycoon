// 档案页左栏：实时 3D 立绘站在一块斜切的展台上，名号、稀有度、六维压在下面。
import { InjuryBadge } from '../ui/Injury'
import { heroLookOf } from './look'
import { usePortrait } from './bake'
import { portraitOf } from '../../domain/avatar/portrait'
import { lazy, Suspense } from 'react'

import { getCulture } from '../../data/cultures'
import { PROPERTY_NAMES } from '../../data/properties'
import { WEAPONS } from '../../data/weapons'
import { useI18n } from '../../hooks/useI18n'
import type { Fighter } from '../../models/Fighter'
import { SkillBadge, TalentBadge } from '../SkillBadge'
import { rarityStyle } from '../ui/rarity'
import { RarityBadge } from '../ui/RarityBadge'
import { gearOfWeapon } from './portrait'
import { loadoutOf } from '../../domain/combat/loadout'

const HeroStage = lazy(() => import('./HeroStage').then((m) => ({ default: m.HeroStage })))

export function HeroPanel({ fighter }: { fighter: Fighter }) {
  const i18n = useI18n()
  const { t } = i18n
  const weapon = WEAPONS[fighter.preferredWeapon]
  const look = heroLookOf(fighter)
  const pic = usePortrait({
    weapon: weapon.type,
    gender: fighter.gender,
    portrait: portraitOf(fighter),
  })
  const culture = getCulture(fighter.cultureName)
  const gifted = new Set(culture.giftedSkills)
  const st = rarityStyle(fighter.rare)
  const dead = fighter.status === 'dead'

  return (
    <section
      className={`cut-card relative flex flex-col overflow-hidden bg-gradient-to-b from-night-600 via-night-800 to-night-900 [--cut:22px] ${st.frame}`}
    >
      {/* 展台：稀有度色的光 + 斜线 + 脚下一圈钴蓝 */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 60% 45% at 50% 38%, ${st.glow}, transparent 70%)`,
        }}
      />
      <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(-60deg,transparent_0_26px,rgba(255,255,255,.035)_26px_28px)]" />
      <div className="relative h-[460px]">
        <div className="absolute bottom-3 left-1/2 h-8 w-1/2 -translate-x-1/2 rounded-[50%] bg-cobalt-500/40 blur-md" />
        <Suspense
          fallback={
            <img
              src={pic.src}
              alt=""
              className="absolute inset-0 h-full w-full object-contain object-bottom"
            />
          }
        >
          {!dead && (
            <HeroStage
              key={fighter.id}
              gear={gearOfWeapon(weapon.type)}
              female={look.female}
              look={look.look}
              className="!absolute inset-0"
            />
          )}
        </Suspense>
        <RarityBadge rare={fighter.rare} className="absolute left-5 top-5" />
        {fighter.status === 'injured' && (
          <InjuryBadge fighter={fighter} className="absolute bottom-4 left-5 !text-sm" />
        )}
      </div>

      <div className="relative bg-night-950/70 px-6 pb-5 pt-4 backdrop-blur-sm">
        <div className="text-sm font-bold text-verm-300">{i18n.nicknameQuoted(fighter)}</div>
        <h2 className={`title-hero text-4xl leading-tight ${dead ? 'line-through' : ''}`}>
          {i18n.fullName(fighter)}
        </h2>
        <div className="mt-1 text-sm text-ink-700">
          {i18n.culture(culture.name)} · {i18n.profession(fighter)} · {i18n.gender(fighter.gender)}{' '}
          ·{' '}
          {t('fighter.weaponLine', {
            weapon: i18n.weapon(weapon.name),
            n: fighter.proficiencies[fighter.preferredWeapon],
          })}
        </div>
        <GearLine fighter={fighter} />
        <div className="mt-3 grid grid-cols-6 gap-1.5">
          {PROPERTY_NAMES.map((n, i) => (
            <div
              key={n}
              title={i18n.property(i)}
              className="cut bg-cobalt-500/18 py-1.5 text-center shadow-[inset_0_2px_0_var(--color-cobalt-500)] [--cut:6px]"
            >
              <div className="text-[13px] text-ink-500">
                {i18n.locale === 'zh' ? i18n.property(i) : i18n.propertyShort(i)}
              </div>
              <div className="num text-2xl leading-none text-white">{fighter.properties[i]}</div>
            </div>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {fighter.skills.map((s) => (
            <SkillBadge key={s} name={s} gifted={gifted.has(s)} />
          ))}
        </div>
        {fighter.talents.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-1">
            {fighter.talents.map((tal) => (
              <TalentBadge key={tal} name={tal} />
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

/** 上场带什么：右手 / 左臂 / 备用，各标单手双手 —— 盾只配单手兵器 */
function GearLine({ fighter }: { fighter: Fighter }) {
  const i18n = useI18n()
  const { t } = i18n
  const kit = loadoutOf(fighter.proficiencies, fighter.preferredWeapon)
  const main = WEAPONS[kit.main]
  const spare = kit.second !== undefined ? WEAPONS[kit.second] : undefined
  const grip = (g: string) => (g === 'two' ? t('fighter.gear.two') : t('fighter.gear.one'))
  const chip = 'cut bg-night-950/60 px-2 py-0.5 [--cut:5px]'
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px] text-ink-700">
      <span className={chip}>
        {t('fighter.gear.main', { w: i18n.weapon(main.name) })}
        <span className="ml-1 text-gold-300">{grip(main.grip)}</span>
      </span>
      {kit.offhand !== undefined && (
        <span className={chip}>
          {t('fighter.gear.off', { w: i18n.weapon(WEAPONS[kit.offhand].name) })}
        </span>
      )}
      {spare && (
        <span className={chip}>
          {t('fighter.gear.spare', { w: i18n.weapon(spare.name) })}
          <span className="ml-1 text-gold-300">{grip(spare.grip)}</span>
        </span>
      )}
      {kit.offhand !== undefined && (main.grip === 'two' || spare?.grip === 'two') && (
        <span className="text-[12px] text-ink-500">{t('fighter.gear.slung')}</span>
      )}
    </div>
  )
}
