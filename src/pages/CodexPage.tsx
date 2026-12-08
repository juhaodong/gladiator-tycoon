// 百科：游戏里所有「词条」的总表 —— 技能、天赋、出身、属性、武器与流派、稀有度、地形、设施、战斗术语。
//
// 条目全部从 data/ 现生成，不另存一份：加了技能、改了武器数值，这一页自己就跟着变。
// data/ 里没有的说明（技能实际做了什么、属性管什么）在 i18n/messages/codex.ts。
//
// 搜索同时匹配当前语言的名称、中文原名和说明正文。

import { useMemo, useState, type ReactNode } from 'react'

import { SkillBadge } from '../components/SkillBadge'
import { PageHeader } from '../components/ui/PageHeader'
import { RarityBadge } from '../components/ui/RarityBadge'
import { GAME_CONSTANTS } from '../data/constants'
import { CULTURES } from '../data/cultures'
import { FACILITIES, FACILITY_ORDER } from '../data/facilities'
import { PROPERTY_NAMES } from '../data/properties'
import { RARES, RARE_ROLL } from '../data/rares'
import { SKILLS, SKILL_TUNING } from '../data/skills'
import { TALENTS } from '../data/talents'
import { TERRAIN } from '../data/terrain'
import { WEAPONS } from '../data/weapons'
import { useI18n } from '../hooks/useI18n'
import type { MessageKey } from '../i18n'
import { ludusText } from '../i18n/glossary/ludus'
import { useUIStore } from '../store/ui'
import { TACTIC_ORDER } from '../data/tactics'
import { TacticTag } from '../components/ui/Tactic'
import { tacticDesc, tacticName, tacticStats } from '../components/ui/tacticText'

const CODEX_CATEGORIES = [
  'skills',
  'talents',
  'cultures',
  'attributes',
  'weapons',
  'rarity',
  'terrain',
  'facilities',
  'tactics',
  'terms',
] as const
type CodexCategory = (typeof CODEX_CATEGORIES)[number]

interface Entry {
  id: string
  /** 搜索用的全文（已转小写） */
  hay: string
  node: ReactNode
  /** 小条目（天赋）排成密一点的网格 */
  compact?: boolean
}

const TERMS = ['stun', 'skip', 'stamina', 'combo', 'nearDeath', 'surrender', 'rest'] as const

/** 每档稀有度的出现概率：骰子落在 (上一档阈值, 本档阈值] 的比例 */
function rareOdds(): number[] {
  const span = RARE_ROLL.max - RARE_ROLL.min + 1
  let prev = RARE_ROLL.min - 1
  return RARES.map((r) => {
    const n = Math.min(r.threshold, RARE_ROLL.max) - prev
    prev = r.threshold
    return (n / span) * 100
  })
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : `${n}`
}

export function CodexPage() {
  const navigate = useUIStore((s) => s.navigate)
  const i18n = useI18n()
  const { t, locale } = i18n
  const [cat, setCat] = useState<CodexCategory | 'all'>('all')
  const [query, setQuery] = useState('')

  const sections = useMemo(() => {
    const tk = (k: string, p?: Record<string, string | number>) => t(k as MessageKey, p)
    const hay = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' ').toLowerCase()

    // ── 技能 ────────────────────────────────────────────
    const skills: Entry[] = [...SKILLS]
      .sort((a, b) => Number(!!a.special) - Number(!!b.special))
      .map((s) => {
        const name = i18n.skill(s.name)
        const effect = tk(`codex.skills.${s.name}`)
        const flavor = i18n.skillDesc(s.name)
        const givers = CULTURES.filter((c) => c.giftedSkills.includes(s.name)).map((c) =>
          i18n.culture(c.name),
        )
        const trigger =
          s.chance >= 100
            ? `${i18n.timing(s.timing)} · ${t('codex.skill.always')}`
            : t('codex.skill.trigger', { timing: i18n.timing(s.timing), n: s.chance })
        return {
          id: s.name,
          hay: hay(name, s.name, effect, flavor, i18n.timing(s.timing), ...givers),
          node: (
            <Card key={s.name}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h3 className={`text-xl font-black ${s.special ? 'text-gold-200' : 'text-white'}`}>
                  {name}
                </h3>
                <span className="text-sm font-bold text-cobalt-300">{trigger}</span>
              </div>
              {(s.special || s.weight < 1 || givers.length > 0) && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {s.special && <Tag tone="gold">{t('codex.skill.special')}</Tag>}
                  {!s.special && s.weight < 1 && <Tag tone="verm">{t('codex.skill.rare')}</Tag>}
                  {givers.length > 0 && (
                    <Tag tone="gold">{t('codex.skill.giftedBy', { list: givers.join(' · ') })}</Tag>
                  )}
                </div>
              )}
              <p className="mt-2.5 text-[15px] leading-7 text-ink-900">{effect}</p>
              <p className="mt-1.5 font-serif text-sm italic text-ink-500">
                {t('codex.skill.quote', { text: flavor })}
              </p>
            </Card>
          ),
        }
      })

    // ── 天赋 ────────────────────────────────────────────
    const talents: Entry[] = TALENTS.map((name) => {
      const label = i18n.talent(name)
      return {
        id: name,
        compact: true,
        hay: hay(label, name),
        node: (
          <div
            key={name}
            className="tablet cut px-4 py-2.5 text-center [--cut:8px]"
            title={locale === 'zh' ? undefined : name}
          >
            <span className="text-base font-bold text-white">{label}</span>
            {locale !== 'zh' && <span className="ml-2 text-sm text-ink-500">{name}</span>}
          </div>
        ),
      }
    })

    // ── 出身 ────────────────────────────────────────────
    const cultures: Entry[] = CULTURES.map((c) => {
      const name = i18n.culture(c.name)
      const flavor = i18n.cultureFlavor(c.name)
      const bonus = c.bonus
        .map((v, i) => (v ? { i, v } : null))
        .filter((x): x is { i: number; v: number } => x !== null)
      return {
        id: c.name,
        hay: hay(name, c.name, flavor, ...c.giftedSkills.map((s) => `${i18n.skill(s)} ${s}`)),
        node: (
          <Card key={c.name}>
            <h3 className="text-xl font-black text-white">{name}</h3>
            <p className="mt-0.5 text-sm text-ink-500">
              {t('codex.culture.style')}：{flavor}
            </p>
            <dl className="mt-3 space-y-2 text-[15px]">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <dt className="w-28 shrink-0 text-sm text-ink-500">{t('codex.culture.bonus')}</dt>
                <dd className="m-0 flex flex-wrap gap-x-3 gap-y-1 text-ink-900">
                  {bonus.length === 0
                    ? t('codex.culture.none')
                    : bonus.map(({ i, v }) => (
                        <span key={i}>
                          {i18n.property(i)} <span className="num text-gold-400">{signed(v)}</span>
                        </span>
                      ))}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <dt className="w-28 shrink-0 text-sm text-ink-500">{t('codex.culture.gifted')}</dt>
                <dd className="m-0 flex flex-wrap gap-1.5">
                  {c.giftedSkills.length === 0 ? (
                    <span className="text-ink-900">{t('codex.culture.none')}</span>
                  ) : (
                    c.giftedSkills.map((s) => <SkillBadge key={s} name={s} size="md" gifted />)
                  )}
                </dd>
              </div>
            </dl>
          </Card>
        ),
      }
    })

    // ── 属性 ────────────────────────────────────────────
    const attributes: Entry[] = PROPERTY_NAMES.map((zh, i) => {
      const name = i18n.property(i)
      const body = tk(`codex.attr.p${i}`)
      return {
        id: zh,
        hay: hay(name, zh, i18n.propertyShort(i), body),
        node: (
          <Card key={zh}>
            <div className="flex items-baseline gap-3">
              <span className="num text-3xl text-gold-400">{i18n.propertyShort(i)}</span>
              <h3 className="text-xl font-black text-white">{name}</h3>
            </div>
            <p className="mt-2 text-[15px] leading-7 text-ink-900">{body}</p>
          </Card>
        ),
      }
    })

    // ── 武器 · 流派 ─────────────────────────────────────
    const weapons: Entry[] = WEAPONS.map((w) => {
      const school = tk(`codex.weapon.schools.${w.type}.name`)
      const desc = tk(`codex.weapon.schools.${w.type}.desc`)
      const wname = i18n.weapon(w.name)
      // 盾是副手：不拿来砍人，只列韧性和耐久（出手用右手那件兵器的数值）
      const stats: [string, string | number][] =
        w.grip === 'off'
          ? [
              [t('codex.weapon.grip'), t('codex.weapon.gripValue.off')],
              [t('codex.weapon.toughness'), w.toughness],
            ]
          : [
              [t('codex.weapon.grip'), t(`codex.weapon.gripValue.${w.grip}`)],
              [t('codex.weapon.range'), t('codex.weapon.rangeValue', { a: w.rear, b: w.far })],
              [t('codex.weapon.damage'), w.damage],
              [t('codex.weapon.toughness'), w.toughness],
            ]
      if (w.count) stats.push([t('codex.weapon.ammo'), w.count])
      if (w.hp) stats.push([t('codex.weapon.shield'), w.hp])
      return {
        id: w.name,
        hay: hay(school, wname, w.name, i18n.proficiency(w.proficiency), desc),
        node: (
          <Card key={w.name}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h3 className="text-xl font-black text-white">{school}</h3>
              <span className="text-sm font-bold text-gold-200">{wname}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {stats.map(([k, v]) => (
                <div key={k} className="cut bg-night-950/60 px-3 py-1 [--cut:6px]">
                  <div className="text-xs text-ink-500">{k}</div>
                  <div className="num text-lg leading-tight text-white">{v}</div>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[15px] leading-7 text-ink-900">{desc}</p>
          </Card>
        ),
      }
    })
    weapons.push({
      id: 'weapon-rules',
      hay: hay(
        t('codex.weapon.hands'),
        t('codex.weapon.armour'),
        t('codex.weapon.falloff'),
        t('codex.weapon.toughness'),
      ),
      node: (
        <Card key="weapon-rules" tone="note">
          <p className="text-[15px] leading-7 text-ink-900">{t('codex.weapon.hands')}</p>
          <p className="mt-2 text-[15px] leading-7 text-ink-900">{t('codex.weapon.armour')}</p>
          <p className="mt-2 text-[15px] leading-7 text-ink-900">{t('codex.weapon.falloff')}</p>
        </Card>
      ),
    })

    // ── 稀有度 ──────────────────────────────────────────
    const odds = rareOdds()
    const rarity: Entry[] = RARES.map((r, i) => {
      const rows: [string, string | number][] = [
        [t('codex.rare.odds'), `${odds[i].toFixed(1)}%`],
        [t('codex.rare.slots'), r.talent],
        [t('codex.rare.baseProp'), r.baseProperty],
        [t('codex.rare.baseWeapon'), r.baseWeapon],
        [t('codex.rare.value'), r.baseValue],
      ]
      return {
        id: r.type,
        hay: hay(i18n.rare(r.type), r.type),
        node: (
          <Card key={r.type}>
            <RarityBadge rare={r.type} className="text-sm" />
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[15px]">
              {rows.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-ink-500">{k}</dt>
                  <dd className="num m-0 text-right text-lg text-white">{v}</dd>
                </div>
              ))}
            </dl>
          </Card>
        ),
      }
    })

    // ── 地形 ────────────────────────────────────────────
    const terrainParams = {
      pillar: {},
      platform: {
        move: TERRAIN.platform.moveBonus,
        hit: TERRAIN.platform.hit,
        dmg: TERRAIN.platform.damageMult,
        los: TERRAIN.platform.losOverWalls,
      },
      pit: {
        move: TERRAIN.pit.moveMult,
        dmg: TERRAIN.pit.meleeDamageMult,
        dodge: signed(TERRAIN.pit.dodge),
      },
    } as const
    const terrain: Entry[] = (['pillar', 'platform', 'pit'] as const).map((k) => {
      const name = tk(`codex.terrain.${k}.name`)
      const desc = tk(`codex.terrain.${k}.desc`, terrainParams[k])
      return {
        id: k,
        hay: hay(name, desc),
        node: (
          <Card key={k}>
            <h3 className="text-xl font-black text-white">{name}</h3>
            <p className="mt-2 text-[15px] leading-7 text-ink-900">{desc}</p>
          </Card>
        ),
      }
    })

    // ── 设施 ────────────────────────────────────────────
    const facilities: Entry[] = FACILITY_ORDER.map((key) => {
      const def = FACILITIES[key]
      const text = (field: string, zh: string) => ludusText(locale, 'facility', key, zh, field)
      const name = text('name', def.name)
      const blurb = text('blurb', def.blurb)
      const effects = def.tiers.map((tier, i) => text(`effect${i + 1}`, tier.effect))
      return {
        id: key,
        hay: hay(name, def.name, def.en, blurb, ...effects),
        node: (
          <Card key={key}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h3 className="text-xl font-black text-white">{name}</h3>
              {def.optIn && <Tag tone="verm">{t('codex.facility.optIn')}</Tag>}
            </div>
            <p className="mt-1 text-sm text-ink-500">{blurb}</p>
            <ol className="mt-3 space-y-2">
              {def.tiers.map((tier, i) => {
                const upkeep = [
                  tier.gold ? t('facility.gold', { n: signed(tier.gold) }) : '',
                  tier.lifestock ? t('facility.lifestock', { n: signed(tier.lifestock) }) : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
                return (
                  <li key={i} className="cut bg-night-950/50 px-3 py-2 [--cut:6px]">
                    <div className="flex flex-wrap items-baseline gap-x-3 text-sm">
                      <span className="font-black text-gold-400">
                        {t('codex.facility.level', { n: i + 1 })}
                      </span>
                      {tier.cost > 0 && (
                        <span className="text-ink-500">
                          {t('codex.facility.cost', { n: tier.cost })}
                        </span>
                      )}
                      <span className="text-ink-500">
                        {t('codex.facility.upkeep')} {upkeep || t('facility.free')}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[15px] leading-6 text-ink-900">{effects[i]}</div>
                  </li>
                )
              })}
            </ol>
          </Card>
        ),
      }
    })

    // ── 战斗术语 ────────────────────────────────────────
    const termParams: Record<(typeof TERMS)[number], Record<string, string | number>> = {
      stun: { n: GAME_CONSTANTS.STAMINA_COST_GETUP },
      skip: {},
      stamina: {
        attack: GAME_CONSTANTS.STAMINA_COST_ATTACK,
        block: GAME_CONSTANTS.STAMINA_COST_BLOCK,
        regen: GAME_CONSTANTS.STAMINA_RECOVERY_PER_ROUND,
      },
      combo: {},
      nearDeath: { n: Math.round(SKILL_TUNING.lastStandHp * 100) },
      surrender: { n: Math.round(GAME_CONSTANTS.SURRENDER_HP_THRESHOLD * 100) },
      rest: {},
    }
    // ── 军令 ────────────────────────────────────────────
    const tactics: Entry[] = TACTIC_ORDER.map((id) => {
      const name = tacticName(i18n, id)
      const desc = tacticDesc(i18n, id)
      const stats = tacticStats(i18n, id)
      return {
        id,
        hay: hay(name, desc, stats),
        node: (
          <Card key={id}>
            <div className="flex items-center gap-3">
              <TacticTag i18n={i18n} id={id} className="!px-3 !py-1 !text-base" />
            </div>
            <p className="mt-2 text-[15px] leading-7 text-ink-900">{desc}</p>
            <p className="mt-1 text-[14px] leading-6 tabular-nums text-ink-600">{stats}</p>
          </Card>
        ),
      }
    })

    const terms: Entry[] = TERMS.map((k) => {
      const name = tk(`codex.terms.${k}.name`)
      const desc = tk(`codex.terms.${k}.desc`, termParams[k])
      return {
        id: k,
        hay: hay(name, desc),
        node: (
          <Card key={k}>
            <h3 className="text-xl font-black text-white">{name}</h3>
            <p className="mt-2 text-[15px] leading-7 text-ink-900">{desc}</p>
          </Card>
        ),
      }
    })

    return {
      skills,
      talents,
      cultures,
      attributes,
      weapons,
      rarity,
      terrain,
      facilities,
      tactics,
      terms,
    } satisfies Record<CodexCategory, Entry[]>
  }, [i18n, locale, t])

  const q = query.trim().toLowerCase()
  const visible = CODEX_CATEGORIES.filter((c) => cat === 'all' || q || c === cat)
    .map((c) => ({ c, entries: q ? sections[c].filter((e) => e.hay.includes(q)) : sections[c] }))
    .filter((s) => s.entries.length > 0)

  return (
    <div className="mx-auto max-w-[100rem] space-y-5 px-10 py-6 max-md:space-y-4 max-md:px-3 max-md:py-4">
      <PageHeader
        kicker={t('codex.kicker')}
        title={t('codex.title')}
        sub={t('codex.sub')}
        onBack={() => navigate('home')}
        right={
          <div className="relative w-[min(26rem,80vw)]">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('codex.search')}
              className="cut w-full bg-night-900/90 py-2.5 pl-4 pr-16 text-base text-white shadow-[inset_0_0_0_1px_rgba(245,184,46,.55)] outline-none placeholder:text-ink-500 focus:shadow-[inset_0_0_0_2px_rgba(245,184,46,.9)] [--cut:10px]"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-sm text-ink-500 hover:text-white"
              >
                {t('codex.clear')}
              </button>
            )}
          </div>
        }
      />

      {/* 分类：搜索时所有分类一起搜，选中态失效 */}
      <nav className="flex flex-wrap gap-2">
        {(['all', ...CODEX_CATEGORIES] as const).map((c) => {
          const on = !q && cat === c
          const n = c === 'all' ? null : sections[c].length
          return (
            <button
              key={c}
              onClick={() => {
                setCat(c)
                setQuery('')
              }}
              className={`cut px-4 py-2 text-base font-black transition [--cut:8px] ${
                on
                  ? 'bg-gradient-to-r from-gold-400 to-gold-600 text-night-950'
                  : 'bg-night-900/80 text-ink-700 shadow-[inset_0_0_0_1px_rgba(91,140,255,.35)] hover:text-white'
              }`}
            >
              {c === 'all' ? t('codex.all') : t(`codex.cat.${c}`)}
              {n !== null && (
                <span className={`num ml-1.5 text-sm ${on ? 'text-night-950/70' : 'text-ink-500'}`}>
                  {n}
                </span>
              )}
            </button>
          )
        })}
      </nav>

      {visible.length === 0 ? (
        <p className="py-16 text-center text-lg text-ink-500">
          {t('codex.noResult', { q: query.trim() })}
        </p>
      ) : (
        visible.map(({ c, entries }) => (
          <section key={c} className="space-y-3">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-cobalt-500/30 pb-2">
              <h2 className="text-2xl font-black text-gold-200">{t(`codex.cat.${c}`)}</h2>
              <span className="text-sm text-ink-500">
                {t('codex.count', { n: entries.length })}
              </span>
            </div>
            {!q && (
              <p className="max-w-5xl text-[15px] leading-7 text-ink-700">
                {t(`codex.blurb.${c}`)}
              </p>
            )}
            <div
              className={
                entries[0]?.compact
                  ? 'grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-2'
                  : 'grid gap-3 md:grid-cols-2 2xl:grid-cols-3'
              }
            >
              {entries.map((e) => e.node)}
            </div>
          </section>
        ))
      )}
    </div>
  )
}

function Card({ children, tone }: { children: ReactNode; tone?: 'note' }) {
  return (
    <article
      className={`cut-card px-5 py-4 [--cut:12px] ${
        tone === 'note' ? 'border border-gold-400/40 bg-gold-400/8' : 'tablet'
      }`}
    >
      {children}
    </article>
  )
}

function Tag({
  children,
  tone,
  title,
}: {
  children: ReactNode
  tone: 'gold' | 'verm'
  title?: string
}) {
  const cls =
    tone === 'gold'
      ? 'bg-gold-400/12 text-gold-200 shadow-[inset_0_0_0_1px_rgba(245,184,46,.6)]'
      : 'bg-verm-500/15 text-verm-300 shadow-[inset_0_0_0_1px_rgba(255,90,60,.5)]'
  return (
    <span
      title={title}
      className={`cut inline-block px-2.5 py-0.5 text-sm font-bold [--cut:6px] ${cls}`}
    >
      {children}
    </span>
  )
}
