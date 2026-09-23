// 报名点将 / 自办一场。从主页的名帖点进来 —— 不再跳页，压在院子上开一张羊皮纸。
//
// 派几个人由赛事档次说了算，玩家挑人（docs/06 §3.2）。点满之后这张纸还会告诉他
// 三件他以前看不到的事（docs/06 §3.2.2）：
//   对面是谁、大概来多少人、这一场大概能进多少钱。
//
// hosted = true 时这是**自办主场**：可以自己挑档次与票价，先掏主办费，门票分成归你。

import { useEffect, useMemo, useState } from 'react'

import { TICKET_PRICES, TIER_AUDIENCE, type TicketPriceId } from '../data/audience'
import { PROFICIENCY_NAMES } from '../data/proficiencies'
import { PROPERTY_NAMES } from '../data/properties'
import { TOURNAMENTS, type MatchTier } from '../data/tournaments'
import {
  checkEligibility,
  deployable,
  hostedMatch,
  type ScheduledMatch,
  awayFighterIds,
} from '../domain/progression'
import type { Fighter } from '../models/Fighter'
import type { MatchPlan } from '../models/Match'
import type { Save } from '../models/Save'
import { matchService } from '../services'
import { Button } from './Button'
import { FighterAvatar } from './FighterAvatar'

/** 稀有度配色，和卡册保持一致 */
const RARE_STYLE: Record<string, string> = {
  普通: 'bg-ink-500/20 text-ink-700 border-ink-500/40',
  优秀: 'bg-blood-700/15 text-blood-700 border-blood-700/40',
  天才: 'bg-bronze-600/20 text-bronze-600 border-bronze-600/50',
}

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
  const roster = deployable(save.fighters, save.listings, awayFighterIds(save.expeditions))
  const el = checkEligibility(
    match,
    save.manager,
    save.fighters,
    save.playedMatchIds ?? [],
    save.listings,
    awayFighterIds(save.expeditions),
  )

  const toggle = (id: string) =>
    setPicked((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= size) return prev
      return [...prev, id]
    })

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
          })
        : null,
    // match 每次渲染都是新对象，用它的 id 当依赖
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [save, match.id, picked, hosted, ticket, seed, size],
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
            <h2 className="font-serif text-2xl tracking-wide text-ink-900">{match.def.label}</h2>
            <span className="shrink-0 text-xs tabular-nums text-ink-500">
              派 {size} 人 · 第 {match.dayIndex} 日
            </span>
          </div>
          <p className="mt-1 font-serif text-sm leading-6 text-ink-700">{match.def.blurb}</p>

          <div className="mt-3 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
            {hosted ? (
              <span className="font-serif tabular-nums text-ink-900">
                门票归你
                <span className="ml-1 text-xs text-ink-500">
                  · 先付主办费 {hostCost.toLocaleString()} g · 自办没有城邦彩头
                </span>
              </span>
            ) : (
              <span className="font-serif tabular-nums text-ink-900">
                {match.def.goldWinMin.toLocaleString()}–{match.def.goldWinMax.toLocaleString()}
                <span className="ml-1 text-xs text-ink-500">金币</span>
              </span>
            )}
            <span className="text-xs tabular-nums text-ink-500">声望 +{match.def.prestigeWin}</span>
            <span className="text-xs text-blood-700">阵亡即永久失去</span>
          </div>

          {hosted && (
            <div className="mt-3 space-y-2 border-t border-ink-900/12 pt-3">
              <Picker
                label="办哪一档"
                items={HOSTABLE.map((t) => {
                  const e = checkEligibility(
                    hostedMatch(t, save.manager.dayIndex),
                    save.manager,
                    save.fighters,
                    save.playedMatchIds ?? [],
                    save.listings,
                    awayFighterIds(save.expeditions),
                  )
                  return {
                    id: t,
                    name: TOURNAMENTS[t].label,
                    hint: `${TOURNAMENTS[t].squadSize} 人 · 主办 ${TIER_AUDIENCE[t].hostCost} g`,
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
                label="票价"
                items={TICKET_PRICES.map((t) => ({
                  id: t.id,
                  name: t.name,
                  hint: `${t.price} g · 到场 ×${t.attendanceMult}`,
                }))}
                value={ticket}
                onPick={(t) => setTicket(t as TicketPriceId)}
              />
              {!affordable && (
                <p className="text-xs text-blood-700">
                  · 主办费不够：需 {hostCost} g，你有 {save.manager.gold} g
                </p>
              )}
            </div>
          )}

          {!el.ok && (
            <ul className="mt-3 space-y-0.5 border-t border-ink-900/12 pt-2 text-xs text-blood-700">
              {el.reasons.map((r) => (
                <li key={r}>· {r}</li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex items-baseline justify-between border-t border-ink-900/15 pt-3">
            <span className="text-[10px] uppercase tracking-[0.25em] text-ink-500">点将</span>
            <span className="text-xs tabular-nums text-ink-500">
              {picked.length} / {size}
              {picked.length === size && <span className="ml-2 text-bronze-600">已满</span>}
            </span>
          </div>
        </div>

        {/* 名册 */}
        <div className="min-h-0 flex-1 overflow-y-auto px-7 py-3">
          {roster.length === 0 ? (
            <p className="py-10 text-center font-serif text-sm text-ink-500">
              没有能出战的人。伤员在养，挂牌的在等买家。
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {roster.map((f) => (
                <Chip
                  key={f.id}
                  f={f}
                  picked={picked.includes(f.id)}
                  full={!picked.includes(f.id) && picked.length >= size}
                  onClick={() => toggle(f.id)}
                />
              ))}
            </div>
          )}
        </div>

        {/* 对面是谁 + 这一场的账 */}
        <div className="shrink-0 border-t border-ink-900/15 px-7 py-3">
          {!preview ? (
            <p className="py-1 text-center text-xs text-ink-500">
              点满 {size} 人，对面的名字和今天的账就送到你手上。
            </p>
          ) : (
            <>
              <div className="flex items-baseline justify-between">
                <span className="text-[10px] uppercase tracking-[0.25em] text-ink-500">对手</span>
                <button
                  onClick={() => setSeed(matchService.newSeed())}
                  className="text-[11px] text-ink-600 underline decoration-dotted underline-offset-2 hover:text-blood-700"
                >
                  换一批
                </button>
              </div>

              <PowerBar blue={preview.bluePower} red={preview.redPower} />

              <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
                {preview.plan.redRoster.map((f) => (
                  <Foe key={f.id} f={f} />
                ))}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-ink-900/12 pt-2 sm:grid-cols-2">
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-[10px] uppercase tracking-[0.25em] text-ink-500">
                      预计到场
                    </span>
                    <span className="font-serif text-xl tabular-nums text-ink-900">
                      {preview.attendance.attendance.toLocaleString()}
                    </span>
                    <span className="text-[11px] text-ink-500">
                      / {preview.attendance.seats.toLocaleString()} 席
                      {preview.attendance.soldOut && (
                        <span className="ml-1 text-bronze-600">满座</span>
                      )}
                    </span>
                  </div>
                  <ul className="mt-1 space-y-0.5 text-[11px] text-ink-500">
                    <li className="flex justify-between">
                      <span>观众盘 + 路人</span>
                      <span className="tabular-nums">{Math.round(preview.attendance.base)} 人</span>
                    </li>
                    {preview.attendance.factors.map((f) => (
                      <li key={f.label} className="flex justify-between">
                        <span>
                          {f.label}
                          {f.hint && <span className="ml-1 text-ink-300">（{f.hint}）</span>}
                        </span>
                        <span
                          className={`tabular-nums ${f.mult >= 1 ? 'text-bronze-600' : 'text-blood-700'}`}
                        >
                          ×{f.mult.toFixed(2)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <span className="text-[10px] uppercase tracking-[0.25em] text-ink-500">
                    这一场的账
                  </span>
                  <dl className="mt-1 space-y-0.5 text-[11px]">
                    {hosted ? (
                      <>
                        <Coin k="票房（毛）" v={preview.expectedGross} muted />
                        <Coin k="门票分成" v={preview.expectedTicketNet} />
                        <Coin k="主办费" v={-preview.hostCost} />
                      </>
                    ) : (
                      <>
                        <Coin
                          k="胜方彩头"
                          v={match.def.goldWinMin}
                          hint={`最高 ${match.def.goldWinMax} g`}
                        />
                        <Coin k="门票" v={0} muted hint="客场，归主办方" />
                      </>
                    )}
                    <div className="border-t border-ink-900/12 pt-0.5">
                      <Coin
                        k="赢了大致进账"
                        v={
                          hosted
                            ? preview.expectedTicketNet - preview.hostCost
                            : match.def.goldWinMin
                        }
                        strong
                      />
                      <Coin
                        k="输了大致进账"
                        v={hosted ? preview.expectedTicketNet - preview.hostCost : 0}
                      />
                    </div>
                  </dl>
                  <p className="mt-1 text-[10px] leading-relaxed text-ink-500">
                    打得好看观众会涨，磨蹭、投降、和局会掉。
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
            再想想
          </button>
          <Button
            onClick={() => {
              if (!ready || !preview) return
              setStarting(true)
              onStart(preview.plan)
            }}
            disabled={!ready}
          >
            {starting ? '开战中……' : `开 战（${picked.length}/${size}）`}
          </Button>
        </div>
      </div>
    </div>
  )
}

/** 一行斗士。比卡册的大卡紧凑得多 —— 这里是点将，不是看档案。 */
function Chip({
  f,
  picked,
  full,
  onClick,
}: {
  f: Fighter
  picked: boolean
  full: boolean
  onClick(): void
}) {
  const top = f.properties.reduce((b, v, i, arr) => (v > arr[b] ? i : b), 0)
  return (
    <button
      onClick={full ? undefined : onClick}
      disabled={full}
      className={`rounded-sm border px-3 py-2 text-left transition ${
        picked
          ? 'border-blood-700 bg-blood-700/10 shadow-sm'
          : 'border-ink-900/18 hover:border-bronze-600'
      } ${full ? 'cursor-not-allowed opacity-35' : ''}`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="truncate font-serif text-sm text-ink-900">
          {f.name}·{f.familyName}
        </span>
        <span
          className={`shrink-0 rounded-[1px] border px-1 text-[10px] ${
            RARE_STYLE[f.rare] ?? RARE_STYLE['普通']
          }`}
        >
          {f.rare}
        </span>
      </div>
      <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[11px] text-ink-500">
        <span className="truncate">
          {f.cultureName} · {PROFICIENCY_NAMES[f.preferredWeapon]}
        </span>
        <span className="shrink-0 tabular-nums">
          {PROPERTY_NAMES[top]} {f.properties[top]}
        </span>
      </div>
      {picked && <div className="mt-1 text-[10px] tracking-widest text-blood-700">已 点</div>}
    </button>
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
      <span className="w-16 shrink-0 text-[10px] uppercase tracking-[0.2em] text-ink-500">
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
          } ${it.disabled ? 'cursor-not-allowed opacity-35' : ''}`}
        >
          <span className="font-serif">{it.name}</span>
          {it.hint && <span className="ml-1 text-[10px] text-ink-500">{it.hint}</span>}
        </button>
      ))}
    </div>
  )
}

/** 战力对比条。只是配对与观感用，不参与战斗计算。 */
function PowerBar({ blue, red }: { blue: number; red: number }) {
  const total = Math.max(1, blue + red)
  const verdict =
    Math.abs(blue - red) < total * 0.04
      ? '势均力敌'
      : blue > red
        ? blue - red > total * 0.12
          ? '你方明显占优'
          : '你方略占上风'
        : red - blue > total * 0.12
          ? '对面明显更强'
          : '对面略占上风'
  return (
    <div className="mt-1">
      <div className="flex items-baseline justify-between text-[11px]">
        <span className="text-ink-700">我方 {blue}</span>
        <span className="text-ink-500">{verdict}</span>
        <span className="text-blood-700">{red} 对手</span>
      </div>
      <div className="mt-0.5 flex h-1.5 overflow-hidden rounded-sm bg-ink-900/15">
        <div className="bg-ink-700" style={{ width: `${(blue / total) * 100}%` }} />
        <div className="flex-1 bg-blood-700" />
      </div>
    </div>
  )
}

/** 对手小卡：脸 + 关键数字 + 技能。开赛前把该看的都摊开。 */
function Foe({ f }: { f: Fighter }) {
  const top = f.properties.reduce((b, v, i, arr) => (v > arr[b] ? i : b), 0)
  return (
    <div className="flex w-56 shrink-0 gap-2 rounded-sm border border-blood-700/30 bg-blood-700/[0.06] px-2 py-1.5">
      <FighterAvatar fighter={f} size={40} />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-1">
          <span className="truncate font-serif text-sm text-ink-900">
            {f.name}·{f.familyName}
          </span>
          <span
            className={`shrink-0 rounded-[1px] border px-1 text-[9px] ${
              RARE_STYLE[f.rare] ?? RARE_STYLE['普通']
            }`}
          >
            {f.rare}
          </span>
        </div>
        <div className="text-[10px] text-ink-500">
          {f.cultureName} · {PROFICIENCY_NAMES[f.preferredWeapon]}{' '}
          {f.proficiencies[f.preferredWeapon]}
        </div>
        <div className="text-[10px] tabular-nums text-ink-700">
          {PROPERTY_NAMES[top]} {f.properties[top]}
          <span className="ml-1 text-ink-500">· {f.skills.slice(0, 2).join('、')}</span>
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
        {hint && <span className="ml-1 text-[10px] text-ink-300">{hint}</span>}
      </dt>
      <dd className={`tabular-nums ${cls} ${strong ? 'font-semibold' : ''}`}>
        {v > 0 ? '+' : ''}
        {v} g
      </dd>
    </div>
  )
}
