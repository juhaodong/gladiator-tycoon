// 远征：挑一趟差事，挑够人，派出去。
//
// 界面上要一直说清楚的是**代价**：派出去的人不在院里，打不了今天的赛程。
// 所以每一趟都把「几天回来」放在最显眼的地方，选人时也直接标出谁已经出门了。

import { useState } from 'react'

import { EXPEDITIONS, EXPEDITION_ORDER, type ExpeditionKind } from '../data/expeditions'
import { PROPERTY_NAMES } from '../data/properties'
import {
  awayFighterIds,
  checkExpedition,
  projectExpedition,
  type ActiveExpedition,
} from '../domain/progression'
import { nicknameOf } from '../domain/fighter/nickname'
import type { Save } from '../models/Save'
import { Button } from './Button'

interface Props {
  save: Save
  onClose: () => void
  onSend: (kind: ExpeditionKind, ids: string[]) => void
}

export function ExpeditionDialog({ save, onClose, onSend }: Props) {
  const [kind, setKind] = useState<ExpeditionKind>('escort')
  const [picked, setPicked] = useState<string[]>([])

  const def = EXPEDITIONS[kind]
  const away = awayFighterIds(save.expeditions)
  const squad = save.fighters.filter((f) => picked.includes(f.id))
  const gate = checkExpedition({ def, squad, influence: save.manager.influence, away })
  const outlook = projectExpedition(def, squad)

  const roster = save.fighters.filter((f) => f.status !== 'dead' && f.status !== 'retired')

  function toggle(id: string) {
    setPicked((p) =>
      p.includes(id) ? p.filter((x) => x !== id) : p.length >= def.squadSize ? p : [...p, id],
    )
  }

  function pickKind(k: ExpeditionKind) {
    setKind(k)
    setPicked([]) // 每趟人数不同，换差事就得重挑
  }

  return (
    <div
      className="absolute inset-0 z-50 grid place-items-center bg-sand-950/75 px-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="parchment max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1 bg-gradient-to-r from-bronze-600 via-blood-700 to-bronze-600" />
        <div className="px-7 py-6">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-2xl text-ink-900">出远门</h2>
            <span className="font-serif text-xs text-ink-500">
              人不在院里就打不了赛程 —— 这是它的代价
            </span>
          </div>

          {/* ── 在外面的队伍 ─────────────────────── */}
          {(save.expeditions?.length ?? 0) > 0 && (
            <div className="mt-4 rounded-sm border border-ink-900/20 px-4 py-2.5">
              <div className="text-[10px] tracking-widest text-ink-500">还在外面</div>
              <ul className="mt-1 space-y-0.5">
                {save.expeditions!.map((e) => (
                  <OutRow key={e.id} exp={e} save={save} />
                ))}
              </ul>
            </div>
          )}

          {/* ── 挑差事 ───────────────────────────── */}
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            {EXPEDITION_ORDER.map((k) => {
              const d = EXPEDITIONS[k]
              const locked = save.manager.influence < d.minInfluence
              return (
                <button
                  key={k}
                  onClick={() => pickKind(k)}
                  disabled={locked}
                  className={`rounded-sm border px-3 py-3 text-left transition ${
                    kind === k
                      ? 'border-blood-700 bg-blood-700/8'
                      : 'border-ink-900/25 hover:border-bronze-600'
                  } ${locked ? 'opacity-45' : ''}`}
                >
                  <div className="flex items-baseline justify-between">
                    <span className="font-serif text-lg text-ink-900">{d.label}</span>
                    <span className="text-[11px] text-ink-500">{d.days} 天</span>
                  </div>
                  <p className="mt-1 font-serif text-xs leading-5 text-ink-700">{d.blurb}</p>
                  <div className="mt-2 space-y-0.5 text-[11px] tabular-nums text-ink-500">
                    <div>要 {d.squadSize} 人</div>
                    <div>
                      伤 {Math.round(d.injuryChance * 100)}% · 死{' '}
                      <span className={d.deathChance > 0 ? 'text-blood-700' : ''}>
                        {Math.round(d.deathChance * 100)}%
                      </span>
                    </div>
                    {d.captiveChance > 0 && (
                      <div className="text-ink-700">
                        每人 {Math.round(d.captiveChance * 100)}% 押回一个俘虏
                      </div>
                    )}
                    {locked && <div className="text-blood-700">影响力需 {d.minInfluence}</div>}
                  </div>
                </button>
              )
            })}
          </div>

          {/* ── 挑人 ─────────────────────────────── */}
          <div className="mt-5">
            <div className="flex items-baseline justify-between">
              <span className="text-[10px] tracking-widest text-ink-500">
                挑 {def.squadSize} 人（已选 {picked.length}）
              </span>
              <span className="font-serif text-xs text-ink-500">属性越高，带回来的越多</span>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {roster.map((f) => {
                const isAway = away.has(f.id)
                const hurt = f.status === 'injured'
                const off = isAway || hurt
                const on = picked.includes(f.id)
                return (
                  <button
                    key={f.id}
                    onClick={() => toggle(f.id)}
                    disabled={off}
                    className={`rounded-sm border px-2.5 py-2 text-left transition ${
                      on
                        ? 'border-blood-700 bg-blood-700/8'
                        : 'border-ink-900/20 hover:border-bronze-600'
                    } ${off ? 'opacity-40' : ''}`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-serif text-sm text-ink-900">{f.name}</span>
                      <span className="text-[10px] text-ink-500">
                        {isAway ? '在外面' : hurt ? '养伤中' : f.rare}
                      </span>
                    </div>
                    <div className="text-[10px] text-blood-700">「{nicknameOf(f)}」</div>
                    <div className="mt-1 grid grid-cols-6 gap-px text-center">
                      {f.properties.map((p, i) => (
                        <span key={i} className="bg-ink-900/5 py-0.5">
                          <span className="block text-[8px] leading-none text-ink-500">
                            {PROPERTY_NAMES[i][0]}
                          </span>
                          <span className="block text-[10px] leading-tight tabular-nums text-ink-900">
                            {p}
                          </span>
                        </span>
                      ))}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* ── 预估 ─────────────────────────────── */}
          {picked.length > 0 && (
            <div className="mt-5 rounded-sm border-l-4 border-bronze-600 bg-bronze-600/10 py-2.5 pl-4">
              <div className="font-serif text-sm text-ink-900">
                预计带回 · 第 {save.manager.dayIndex + def.days} 日回来
              </div>
              <div className="mt-1 flex flex-wrap gap-x-5 gap-y-0.5 font-serif text-sm tabular-nums text-ink-700">
                <span>生活用品 +{outlook.lifestock}</span>
                <span>金币 +{outlook.gold}</span>
                {outlook.influence > 0 && <span>影响力 +{outlook.influence}</span>}
                {outlook.prestige > 0 && <span>声望 +{outlook.prestige}</span>}
                {outlook.captives > 0 && <span>俘虏 约 {outlook.captives.toFixed(1)} 人</span>}
              </div>
              <div className="mt-1 text-[11px] text-ink-500">
                队伍素质 ×{outlook.quality.toFixed(2)}。没能回来的人不带收成。
                {outlook.captives > 0 && ' 宿舍满了的话，抓回来的当场折成钱。'}
              </div>
            </div>
          )}

          {!gate.ok && picked.length > 0 && (
            <p className="mt-2 font-serif text-sm text-blood-700">{gate.reasons[0]}</p>
          )}

          <div className="mt-6 flex justify-end gap-3">
            <Button variant="ghost" onClick={onClose}>
              再想想
            </Button>
            <Button disabled={!gate.ok} onClick={() => onSend(kind, picked)}>
              派出去
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function OutRow({ exp, save }: { exp: ActiveExpedition; save: Save }) {
  const d = EXPEDITIONS[exp.kind]
  const left = exp.returnsDay - save.manager.dayIndex
  const names = exp.fighterIds
    .map((id) => save.fighters.find((f) => f.id === id)?.name ?? '？')
    .join('、')
  return (
    <li className="flex justify-between font-serif text-sm">
      <span className="text-ink-700">
        {d.label} · {names}
      </span>
      <span className="tabular-nums text-ink-900">
        {left <= 0 ? '今日收工时归来' : `还有 ${left} 天`}
      </span>
    </li>
  )
}
