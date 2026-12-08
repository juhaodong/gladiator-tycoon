// 报名点将 / 自办一场。从主页的名帖点进来 —— 不再跳页，压在院子上开一张羊皮纸。
//
// 派几个人由赛事档次说了算，玩家挑人（docs/06 §3.2）。点满之后这张纸还会告诉他
// 三件他以前看不到的事（docs/06 §3.2.2）：
//   对面是谁、大概来多少人、这一场大概能进多少钱。
//
// hosted = true 时这是**自办主场**：可以自己挑档次与票价，先掏主办费，门票分成归你。

import { InjuryBadge } from './ui/Injury'
import { injuryDaysLeft } from './ui/injuryDays'
import { useEffect, useMemo, useState } from 'react'

import { TICKET_PRICES, TIER_AUDIENCE, getTicketPrice, type TicketPriceId } from '../data/audience'
import { TOURNAMENTS, type MatchTier } from '../data/tournaments'
import {
  checkEligibility,
  deployable,
  hostedMatch,
  type ScheduledMatch,
  busyFighterIds,
} from '../domain/progression'
import { useI18n, type I18n } from '../hooks/useI18n'
import { arenaText, eligibilityText, tierName } from '../i18n/glossary/arena'
import type { AttendanceFactor } from '../domain/audience/attendance'
import type { Fighter } from '../models/Fighter'
import type { MatchPlan } from '../models/Match'
import type { Save } from '../models/Save'
import { matchService } from '../services'
import { Button } from './Button'
import { Bust } from './hero/Bust'
import { RarityBadge } from './ui/RarityBadge'
import { TacticPicker, TacticTag } from './ui/Tactic'
import type { TacticId } from '../data/tactics'
import { SkillTipText } from './SkillBadge'

interface Props {
  /** 日历给的那一场；自办时是 hostedMatch() 造出来的一场 */
  match: ScheduledMatch
  save: Save
  /** true = 自办主场（可挑档次与票价） */
  hosted?: boolean
  onStart(plan: MatchPlan): void
  onClose(): void
}

const HOSTABLE: readonly MatchTier[] = ['daily', 'weekly', 'monthly', 'invitational']

export function MatchDialog({
  match: initialMatch,
  save,
  hosted = false,
  onStart,
  onClose,
}: Props) {
  const [picked, setPicked] = useState<string[]>([])
  const [starting, setStarting] = useState(false)
  const [tier, setTier] = useState<MatchTier>(initialMatch.tier)
  const [ticket, setTicket] = useState<TicketPriceId>('standard')
  const [seed, setSeed] = useState(() => matchService.newSeed())
  /** 每个出战者的军令；点上一个人时默认沿用他上一场的令 */
  const [orders, setOrders] = useState<Record<string, TacticId>>({})
  const i18n = useI18n()
  const { t, locale } = i18n

  // 自办时档次由玩家挑 —— 换档次就是换一张名帖
  const match = hosted ? hostedMatch(tier, save.manager.dayIndex) : initialMatch

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const size = match.def.squadSize
  const hostCost = hosted ? TIER_AUDIENCE[match.tier].hostCost : 0
  const affordable = save.manager.gold >= hostCost
  const roster = deployable(save.fighters, save.listings, busyFighterIds(save))
  const resting = save.fighters.filter((f) => f.status === 'injured')
  const el = checkEligibility(
    match,
    save.manager,
    save.fighters,
    save.playedMatchIds ?? [],
    save.listings,
    busyFighterIds(save),
  )

  const toggle = (id: string) => {
    if (!picked.includes(id) && picked.length < size && !orders[id]) {
      const last = save.fighters.find((f) => f.id === id)?.lastTactic
      setOrders((o) => ({ ...o, [id]: last ?? 'standard' }))
    }
    setPicked((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= size) return prev
      return [...prev, id]
    })
  }

  // 点满阵容才去物色对手 —— 对手是按你的阵容强度匹配出来的
  const preview = useMemo(
    () =>
      picked.length === size
        ? matchService.preview({
            save,
            match,
            blueIds: picked,
            hosted,
            ticket,
            seed,
            blueTactics: orders,
          })
        : null,
    // match 每次渲染都是新对象，用它的 id 当依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [save, match.id, picked, hosted, ticket, seed, size, orders],
  )

  const ready = picked.length === size && el.ok && affordable && !!preview && !starting

  return (
    <div
      className="absolute inset-0 z-50 grid place-items-center bg-sand-950/78 px-4 py-6 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="parchment flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 shrink-0 bg-gradient-to-r from-blood-700 via-bronze-600 to-blood-700" />

        {/* 赛事 */}
        <div className="shrink-0 px-7 pt-6">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="font-serif text-2xl tracking-wide text-ink-900">
              {tierName(locale, match.tier)}
            </h2>
            <span className="shrink-0 text-xs tabular-nums text-ink-500">
              {t('matchDlg.header', { n: size, day: match.dayIndex })}
            </span>
          </div>
          <p className="mt-1 font-serif text-sm leading-6 text-ink-700">
            {arenaText(locale, 'tournament', match.tier, match.def.blurb, 'blurb')}
          </p>

          <div className="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
            {hosted ? (
              <span className="font-serif tabular-nums text-ink-900">
                {t('matchDlg.gateYours')}
                <span className="ml-1 text-xs text-ink-500">
                  {t('matchDlg.hostNote', { cost: hostCost.toLocaleString() })}
                </span>
              </span>
            ) : (
              <span className="font-serif tabular-nums text-ink-900">
                {match.def.goldWinMin.toLocaleString()}–{match.def.goldWinMax.toLocaleString()}
                <span className="ml-1 text-xs text-ink-500">{t('common.gold')}</span>
              </span>
            )}
            <span className="text-xs tabular-nums text-ink-500">
              {t('schedule.prestige', { n: match.def.prestigeWin })}
            </span>
            <span className="text-xs text-blood-700">{t('matchDlg.permadeath')}</span>
          </div>

          {hosted && (
            <div className="mt-3 space-y-2 border-t border-ink-900/12 pt-3">
              <Picker
                label={t('matchDlg.pickTier')}
                items={HOSTABLE.map((t) => {
                  const e = checkEligibility(
                    hostedMatch(t, save.manager.dayIndex),
                    save.manager,
                    save.fighters,
                    save.playedMatchIds ?? [],
                    save.listings,
                    busyFighterIds(save),
                  )
                  return {
                    id: t,
                    name: tierName(locale, t),
                    hint: i18n.t('matchDlg.tierHint', {
                      n: TOURNAMENTS[t].squadSize,
                      cost: TIER_AUDIENCE[t].hostCost,
                    }),
                    disabled: !e.ok,
                  }
                })}
                value={tier}
                onPick={(t) => {
                  setTier(t as MatchTier)
                  setPicked((prev) => prev.slice(0, TOURNAMENTS[t as MatchTier].squadSize))
                  setSeed(matchService.newSeed())
                }}
              />
              <Picker
                label={t('matchDlg.pickTicket')}
                items={TICKET_PRICES.map((tp) => ({
                  id: tp.id,
                  name: arenaText(locale, 'audience', tp.id, tp.name),
                  hint: t('matchDlg.ticketHint', {
                    price: tp.price,
                    crowd: crowdWord(i18n, tp.attendanceMult),
                  }),
                }))}
                value={ticket}
                onPick={(t) => setTicket(t as TicketPriceId)}
              />
              {!affordable && (
                <p className="text-xs text-blood-700">
                  {t('matchDlg.cantAfford', { need: hostCost, have: save.manager.gold })}
                </p>
              )}
            </div>
          )}

          {!el.ok && (
            <ul className="mt-3 space-y-0.5 border-t border-ink-900/12 pt-2 text-xs text-blood-700">
              {el.details.map((d) => {
                const r = eligibilityText(locale, d)
                return <li key={r}>· {r}</li>
              })}
            </ul>
          )}

          <div className="mt-4 flex items-baseline justify-between border-t border-ink-900/15 pt-3">
            <span className="text-[12px] uppercase tracking-[0.25em] text-ink-500">
              {t('matchDlg.muster')}
            </span>
            <span className="text-xs tabular-nums text-ink-500">
              {picked.length} / {size}
              {picked.length === size && (
                <span className="ml-2 text-bronze-600">{t('matchDlg.full')}</span>
              )}
            </span>
          </div>
        </div>

        {/* 名册 */}
        <div className="min-h-0 flex-1 overflow-y-auto px-7 py-3">
          {roster.length === 0 ? (
            <p className="py-10 text-center font-serif text-sm text-ink-500">
              {t('matchDlg.nobody')}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {roster.map((f) => (
                <Chip
                  key={f.id}
                  i18n={i18n}
                  f={f}
                  picked={picked.includes(f.id)}
                  full={!picked.includes(f.id) && picked.length >= size}
                  onClick={() => toggle(f.id)}
                  order={orders[f.id] ?? f.lastTactic ?? 'standard'}
                  onOrder={(id) => setOrders((o) => ({ ...o, [f.id]: id }))}
                />
              ))}
            </div>
          )}
          {/* 养伤的人也列出来：看得见他们还要几天，而不是凭空少了人 */}
          {resting.length > 0 && (
            <div className="mt-3">
              <div className="text-xs font-bold tracking-widest text-verm-300">
                {t('injury.resting')}
              </div>
              <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {resting.map((f) => (
                  <div
                    key={f.id}
                    title={t('injury.how', { n: injuryDaysLeft(f) })}
                    className="cut-card flex items-center gap-3 bg-verm-700/15 py-2 pl-2 pr-3 shadow-[inset_0_0_0_1px_rgba(232,52,58,.55)] [--cut:10px]"
                  >
                    <Bust fighter={f} size={44} className="brightness-75" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-black text-ink-700">
                        {i18n.fullName(f)}
                      </span>
                      <InjuryBadge fighter={f} className="mt-1" />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* 对面是谁 + 这一场的账 */}
        <div className="shrink-0 border-t border-ink-900/15 px-7 py-3">
          {!preview ? (
            <p className="py-1 text-center text-xs text-ink-500">
              {t('matchDlg.pickPrompt', { n: size })}
            </p>
          ) : (
            <>
              <div className="flex items-baseline justify-between">
                <span className="text-[12px] uppercase tracking-[0.25em] text-ink-500">
                  {t('matchDlg.foes')}
                </span>
                <button
                  onClick={() => setSeed(matchService.newSeed())}
                  className="text-[13px] text-ink-600 underline decoration-dotted underline-offset-2 hover:text-blood-700"
                >
                  {t('matchDlg.reroll')}
                </button>
              </div>

              <PowerBar i18n={i18n} blue={preview.bluePower} red={preview.redPower} />

              <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                {preview.plan.redRoster.map((f) => (
                  <Foe
                    key={f.id}
                    i18n={i18n}
                    f={f}
                    order={preview.plan.tactics?.[f.id] ?? 'standard'}
                  />
                ))}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-ink-900/12 pt-2 sm:grid-cols-2">
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[12px] uppercase tracking-[0.25em] text-ink-500">
                      {t('matchDlg.turnout')}
                    </span>
                    <span className="font-serif text-xl tabular-nums text-ink-900">
                      {preview.attendance.attendance.toLocaleString()}
                    </span>
                    <span className="text-[13px] text-ink-500">
                      {t('matchDlg.seats', { n: preview.attendance.seats.toLocaleString() })}
                      {preview.attendance.soldOut && (
                        <span className="ml-1 text-bronze-600">{t('matchDlg.soldOut')}</span>
                      )}
                    </span>
                  </div>
                  <ul className="mt-1 space-y-0.5 text-[13px] text-ink-500">
                    <li className="flex justify-between">
                      <span>{t('matchDlg.base')}</span>
                      <span className="tabular-nums">
                        {t('matchDlg.people', { n: Math.round(preview.attendance.base) })}
                      </span>
                    </li>
                    {preview.attendance.factors.map((f) => {
                      const { label, hint } = factorText(i18n, f)
                      return (
                        <li key={f.label} className="flex justify-between">
                          <span>
                            {label}
                            {hint && (
                              <span className="ml-1 text-ink-300">
                                {t('matchDlg.hint', { hint })}
                              </span>
                            )}
                          </span>
                          <span
                            className={`tabular-nums ${f.mult >= 1 ? 'text-bronze-600' : 'text-blood-700'}`}
                          >
                            {crowdWord(i18n, f.mult)}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </div>

                <div>
                  <span className="text-[12px] uppercase tracking-[0.25em] text-ink-500">
                    {t('matchDlg.accounts')}
                  </span>
                  <dl className="mt-1 space-y-0.5 text-[13px]">
                    {hosted ? (
                      <>
                        <Coin k={t('matchDlg.gross')} v={preview.expectedGross} muted />
                        <Coin k={t('matchDlg.ticketNet')} v={preview.expectedTicketNet} />
                        <Coin k={t('matchDlg.hostCost')} v={-preview.hostCost} />
                      </>
                    ) : (
                      <>
                        <Coin
                          k={t('matchDlg.purse')}
                          v={match.def.goldWinMin}
                          hint={t('matchDlg.purseMax', { n: match.def.goldWinMax })}
                        />
                        <Coin k={t('matchDlg.gate')} v={0} muted hint={t('matchDlg.gateAway')} />
                      </>
                    )}
                    <div className="border-t border-ink-900/12 pt-0.5">
                      <Coin
                        k={t('matchDlg.ifWin')}
                        v={
                          hosted
                            ? preview.expectedTicketNet - preview.hostCost
                            : match.def.goldWinMin
                        }
                        strong
                      />
                      <Coin
                        k={t('matchDlg.ifLose')}
                        v={hosted ? preview.expectedTicketNet - preview.hostCost : 0}
                      />
                    </div>
                  </dl>
                  <p className="mt-1 text-[12px] leading-relaxed text-ink-500">
                    {t('matchDlg.crowdNote')}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        {/* 出战 */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-ink-900/15 px-7 py-4">
          <button
            onClick={onClose}
            className="text-xs text-ink-600 underline decoration-dotted underline-offset-2 hover:text-ink-900"
          >
            {t('matchDlg.later')}
          </button>
          <Button
            onClick={() => {
              if (!ready || !preview) return
              setStarting(true)
              onStart(preview.plan)
            }}
            disabled={!ready}
          >
            {starting ? t('matchDlg.starting') : t('matchDlg.start', { n: picked.length, size })}
          </Button>
        </div>
      </div>
    </div>
  )
}

/** 一行斗士。比卡册的大卡紧凑得多 —— 这里是点将，不是看档案。 */
function Chip({
  i18n,
  f,
  picked,
  full,
  onClick,
  order,
  onOrder,
}: {
  i18n: I18n
  f: Fighter
  picked: boolean
  full: boolean
  onClick(): void
  order: TacticId
  onOrder(id: TacticId): void
}) {
  const top = f.properties.reduce((b, v, i, arr) => (v > arr[b] ? i : b), 0)
  const card = (
    <button
      onClick={full ? undefined : onClick}
      disabled={full}
      className={`cut-card flex items-center gap-3 py-2 pl-2 pr-3 text-left transition [--cut:10px] ${
        picked
          ? 'bg-cobalt-500/30 shadow-[inset_0_0_0_2px_var(--color-cobalt-400)]'
          : 'bg-night-950/40 shadow-[inset_0_0_0_1px_rgba(91,140,255,.3)] hover:bg-cobalt-500/15'
      } ${full ? 'cursor-not-allowed opacity-35' : ''}`}
    >
      <Bust fighter={f} size={52} />
      <span className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <span className="truncate text-sm font-black text-ink-900">{i18n.fullName(f)}</span>
          <RarityBadge rare={f.rare} className="!px-2 !text-[12px]" />
        </div>
        <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[13px] text-ink-500">
          <span className="truncate">
            {i18n.culture(f.cultureName)} · {i18n.proficiency(f.preferredWeapon)}
          </span>
          <span className="shrink-0 tabular-nums">
            {i18n.property(top)} {f.properties[top]}
          </span>
        </div>
        {picked && (
          <div className="mt-1 text-[12px] font-black tracking-widest text-cobalt-300">
            ✓ {i18n.t('matchDlg.picked')}
          </div>
        )}
      </span>
    </button>
  )
  if (!picked) return card
  // 点上了：底下摊开军令（docs/02 §9.1）
  return (
    <div className="flex flex-col">
      {card}
      <div className="cut-card -mt-px bg-night-950/55 px-3 pb-2 pt-1.5 shadow-[inset_0_0_0_1px_rgba(91,140,255,.3)] [--cut:8px]">
        <div className="mb-1 text-[12px] font-black tracking-widest text-gold-400">
          {i18n.t('tactic.label')}
        </div>
        <TacticPicker i18n={i18n} value={order} onPick={onOrder} />
      </div>
    </div>
  )
}

/** 一行可选项（自办的档次与票价共用） */
function Picker({
  label,
  items,
  value,
  onPick,
}: {
  label: string
  items: readonly { id: string; name: string; hint?: string; disabled?: boolean }[]
  value: string
  onPick(id: string): void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="w-16 shrink-0 text-[12px] uppercase tracking-[0.2em] text-ink-500">
        {label}
      </span>
      {items.map((it) => (
        <button
          key={it.id}
          onClick={() => !it.disabled && onPick(it.id)}
          disabled={it.disabled}
          title={it.hint}
          className={`rounded-sm border px-2.5 py-1 text-left text-xs transition ${
            it.id === value
              ? 'border-blood-700 bg-blood-700/10 text-ink-900'
              : 'border-ink-900/18 text-ink-700 hover:border-bronze-600'
          } ${it.disabled ? 'cursor-not-allowed opacity-55' : ''}`}
        >
          <span className="font-serif">{it.name}</span>
          {it.hint && <span className="ml-1 text-[12px] text-ink-500">{it.hint}</span>}
        </button>
      ))}
    </div>
  )
}

/** 战力对比条。只是配对与观感用，不参与战斗计算。 */
function PowerBar({ i18n, blue, red }: { i18n: I18n; blue: number; red: number }) {
  const { t } = i18n
  const total = Math.max(1, blue + red)
  const verdict =
    Math.abs(blue - red) < total * 0.04
      ? t('matchDlg.verdict.even')
      : blue > red
        ? blue - red > total * 0.12
          ? t('matchDlg.verdict.usClear')
          : t('matchDlg.verdict.usSlight')
        : red - blue > total * 0.12
          ? t('matchDlg.verdict.themClear')
          : t('matchDlg.verdict.themSlight')
  return (
    <div className="mt-1">
      <div className="flex items-baseline justify-between text-[13px]">
        <span className="text-ink-700">{t('matchDlg.us', { n: blue })}</span>
        <span className="text-ink-500">{verdict}</span>
        <span className="text-blood-700">{t('matchDlg.them', { n: red })}</span>
      </div>
      <div className="mt-0.5 flex h-1.5 overflow-hidden rounded-sm bg-ink-900/15">
        <div className="bg-cobalt-500" style={{ width: `${(blue / total) * 100}%` }} />
        <div className="flex-1 bg-blood-700" />
      </div>
    </div>
  )
}

/** 对手小卡：脸 + 关键数字 + 技能。开赛前把该看的都摊开。 */
function Foe({ i18n, f, order }: { i18n: I18n; f: Fighter; order: TacticId }) {
  const top = f.properties.reduce((b, v, i, arr) => (v > arr[b] ? i : b), 0)
  return (
    <div className="cut-card flex w-60 shrink-0 items-center gap-2 bg-verm-700/15 py-1.5 pl-1.5 pr-2 shadow-[inset_0_0_0_1px_rgba(232,52,58,.45)] [--cut:8px]">
      <Bust fighter={f} size={46} team="red" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-1">
          <span className="truncate text-sm font-black text-ink-900">{i18n.fullName(f)}</span>
          <RarityBadge rare={f.rare} className="!px-1.5 !text-[11px]" />
        </div>
        <TacticTag i18n={i18n} id={order} className="my-0.5" />
        <div className="truncate text-[12px] text-ink-500">
          {i18n.culture(f.cultureName)} · {i18n.proficiency(f.preferredWeapon)}{' '}
          {f.proficiencies[f.preferredWeapon]}
        </div>
        <div className="truncate text-[12px] tabular-nums text-ink-700">
          {i18n.property(top)} {f.properties[top]}
          <span className="ml-1 text-ink-500">
            ·{' '}
            {f.skills.slice(0, 2).map((s, i) => (
              <span key={s}>
                {i > 0 && i18n.t('matchDlg.skillSep')}
                <SkillTipText name={s} />
              </span>
            ))}
          </span>
        </div>
      </div>
    </div>
  )
}

function Coin({
  k,
  v,
  hint,
  strong,
  muted,
}: {
  k: string
  v: number
  hint?: string
  strong?: boolean
  muted?: boolean
}) {
  const cls = muted
    ? 'text-ink-500'
    : v > 0
      ? 'text-bronze-600'
      : v < 0
        ? 'text-blood-700'
        : 'text-ink-500'
  return (
    <div className="flex items-baseline justify-between">
      <dt className={strong ? 'text-ink-900' : 'text-ink-700'}>
        {k}
        {hint && <span className="ml-1 text-[12px] text-ink-300">{hint}</span>}
      </dt>
      <dd className={`tabular-nums ${cls} ${strong ? 'font-semibold' : ''}`}>
        {v > 0 ? '+' : ''}
        {v} g
      </dd>
    </div>
  )
}

/** 到场因素的显示文字。老结构没有 key 时原样显示中文。 */
function factorText(i18n: I18n, f: AttendanceFactor): { label: string; hint?: string } {
  if (!f.key || i18n.locale === 'zh') return { label: f.label, hint: f.hint }
  const label = i18n.t(`matchDlg.factor.${f.key}`)
  switch (f.key) {
    case 'star':
    case 'satisfaction':
      return { label, hint: i18n.t(`matchDlg.factorHint.${f.key}`, { n: f.params?.n ?? '' }) }
    case 'ticket': {
      const id = f.params?.ticket as TicketPriceId | undefined
      const name = id ? arenaText(i18n.locale, 'audience', id, getTicketPrice(id).name) : f.hint
      return { label, hint: name }
    }
    case 'away':
      return { label, hint: i18n.t('matchDlg.factorHint.away') }
    default:
      return { label, hint: f.hint }
  }
}

/** 到场倍数不给玩家看数字（12-08 Nova），只说人多人少 */
function crowdWord(i18n: I18n, mult: number): string {
  const k =
    mult >= 1.15
      ? 'lots'
      : mult > 1.02
        ? 'more'
        : mult >= 0.98
          ? 'same'
          : mult > 0.85
            ? 'less'
            : 'few'
  return i18n.t(`matchDlg.crowd.${k}`)
}
