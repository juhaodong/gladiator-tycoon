// 报名点将。从主页的名帖点进来 —— 不再跳页，压在院子上开一张羊皮纸。
//
// 派几个人由赛事档次说了算，玩家只挑人（docs/06 §3.2：
// 「玩家在报名时指定出战斗士，一旦报名不能更换」）。

import { useEffect, useState } from 'react'

import { PROFICIENCY_NAMES } from '../data/proficiencies'
import { PROPERTY_NAMES } from '../data/properties'
import {
  checkEligibility,
  deployable,
  type ScheduledMatch,
  awayFighterIds,
} from '../domain/progression'
import type { Fighter } from '../models/Fighter'
import type { Save } from '../models/Save'
import { Button } from './Button'

/** 稀有度配色，和卡册保持一致 */
const RARE_STYLE: Record<string, string> = {
  普通: 'bg-ink-500/20 text-ink-700 border-ink-500/40',
  优秀: 'bg-blood-700/15 text-blood-700 border-blood-700/40',
  天才: 'bg-bronze-600/20 text-bronze-600 border-bronze-600/50',
}

interface Props {
  match: ScheduledMatch
  save: Save
  onStart(match: ScheduledMatch, blueIds: string[]): void
  onClose(): void
}

export function MatchDialog({ match, save, onStart, onClose }: Props) {
  const [picked, setPicked] = useState<string[]>([])
  const [starting, setStarting] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const size = match.def.squadSize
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

  const ready = picked.length === size && el.ok && !starting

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
            <span className="font-serif tabular-nums text-ink-900">
              {match.def.goldWinMin.toLocaleString()}–{match.def.goldWinMax.toLocaleString()}
              <span className="ml-1 text-xs text-ink-500">金币</span>
            </span>
            <span className="text-xs tabular-nums text-ink-500">声望 +{match.def.prestigeWin}</span>
            <span className="text-xs text-blood-700">阵亡即永久失去</span>
          </div>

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
              if (!ready) return
              setStarting(true)
              onStart(match, picked)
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
