// 大厅的当家斗士：左边一列名号与属性，中间一张大立绘（3D 渲染的透明底亮相图）。
// 院里没人时换成一个剪影，告诉玩家去市场。

import { heroLookOf } from './hero/look'
import { usePortrait } from './hero/bake'
import { portraitOf } from '../domain/avatar/portrait'
import { lazy, Suspense } from 'react'

import { getCulture } from '../data/cultures'
import { PROPERTY_NAMES } from '../data/properties'
import { WEAPONS } from '../data/weapons'
import { useI18n } from '../hooks/useI18n'
import type { Fighter } from '../models/Fighter'
import { gearOfWeapon } from './hero/portrait'
import { SkillBadge } from './SkillBadge'
import { rarityStyle } from './ui/rarity'
import { RarityBadge } from './ui/RarityBadge'

// 实时 3D 立绘单独分包：three.js 和 VRM 不压在主页首屏上，加载完之前先放静态图
const HeroStage = lazy(() => import('./hero/HeroStage').then((m) => ({ default: m.HeroStage })))

interface Props {
  fighter: Fighter | undefined
  onOpen: (f: Fighter) => void
  onMarket: () => void
}

export function HallHero({ fighter, onOpen, onMarket }: Props) {
  const i18n = useI18n()
  const { t } = i18n
  const pic = usePortrait(
    fighter
      ? {
          weapon: WEAPONS[fighter.preferredWeapon].type,
          gender: fighter.gender,
          portrait: portraitOf(fighter),
        }
      : { weapon: 'Shield' },
  )

  if (!fighter) {
    return (
      <button
        onClick={onMarket}
        className="absolute left-14 top-40 z-10 w-80 text-left transition hover:translate-x-1 max-md:relative max-md:left-auto max-md:top-auto max-md:order-2 max-md:mx-5 max-md:mt-10 max-md:w-auto"
      >
        <div className="kicker text-sm text-gold-400">{t('home.kicker.lead')}</div>
        <div className="title-hero mt-2 text-4xl">{t('home.leadEmpty')}</div>
        <div className="mt-3 text-sm text-cobalt-300 underline decoration-dotted">
          {t('home.leadEmptyHint')} →
        </div>
      </button>
    )
  }

  const culture = getCulture(fighter.cultureName)
  const gifted = new Set(culture.giftedSkills)
  const weapon = WEAPONS[fighter.preferredWeapon]
  const look = heroLookOf(fighter)
  const st = rarityStyle(fighter.rare)

  return (
    <>
      {/* 立绘：脚下一圈光，身后一团稀有度色的光 */}
      <button
        onClick={() => onOpen(fighter)}
        title={t('home.leadView')}
        className="group absolute bottom-[150px] left-[24%] top-[86px] z-[5] w-[34%] min-w-[420px] max-md:relative max-md:inset-auto max-md:order-2 max-md:h-[56vh] max-md:w-full max-md:min-w-0"
      >
        <div
          className="absolute inset-x-[8%] bottom-[6%] top-[12%] rounded-full blur-3xl transition group-hover:scale-105"
          style={{ background: `radial-gradient(ellipse at 50% 45%, ${st.glow}, transparent 68%)` }}
        />
        <div className="absolute bottom-[3%] left-1/2 h-10 w-[55%] -translate-x-1/2 rounded-[50%] bg-cobalt-500/35 blur-md" />
        <Suspense
          fallback={
            <img
              src={pic.src}
              alt=""
              draggable={false}
              className="relative h-full w-full object-contain object-bottom"
            />
          }
        >
          <HeroStage
            key={fighter.id}
            gear={gearOfWeapon(weapon.type)}
            female={look.female}
            look={look.look}
            className="!absolute inset-0"
          />
        </Suspense>
      </button>

      {/* 名号与属性 */}
      <div className="absolute left-14 top-[132px] z-10 w-[min(26vw,360px)] max-md:relative max-md:left-auto max-md:top-auto max-md:order-3 max-md:-mt-4 max-md:w-auto max-md:px-5">
        <div className="kicker text-sm text-gold-400">{t('home.kicker.lead')}</div>
        <div className="mt-2">
          <RarityBadge rare={fighter.rare} />
        </div>
        <div className="mt-3 text-lg font-bold text-verm-300">{i18n.nicknameQuoted(fighter)}</div>
        <button
          onClick={() => onOpen(fighter)}
          className="title-hero block text-left text-[44px] leading-[1.1] hover:text-gold-200 max-md:text-[32px]"
        >
          {i18n.fullName(fighter)}
        </button>
        <div className="mt-1.5 text-sm text-ink-700">
          {i18n.culture(culture.name)} · {i18n.profession(fighter)} ·{' '}
          {t('fighter.weaponLine', {
            weapon: i18n.weapon(weapon.name),
            n: fighter.proficiencies[fighter.preferredWeapon],
          })}
        </div>

        <div className="mt-5 grid grid-cols-6 gap-1.5">
          {PROPERTY_NAMES.map((n, i) => (
            <div
              key={n}
              title={i18n.property(i)}
              className="cut bg-cobalt-500/18 py-1.5 text-center shadow-[inset_0_2px_0_var(--color-cobalt-500)] [--cut:6px]"
            >
              <div className="text-[11px] text-ink-500">
                {i18n.locale === 'zh' ? i18n.property(i).slice(0, 1) : i18n.propertyShort(i)}
              </div>
              <div className="num text-2xl leading-none text-white">{fighter.properties[i]}</div>
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5">
          {fighter.skills.map((s) => (
            <SkillBadge key={s} name={s} gifted={gifted.has(s)} />
          ))}
        </div>
      </div>
    </>
  )
}
