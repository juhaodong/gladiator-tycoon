// 远征：挑一趟差事，挑够人，派出去。
//
// 界面上要一直说清楚的是**代价**：派出去的人不在院里，打不了今天的赛程。
// 所以每一趟都把「几天回来」放在最显眼的地方，选人时也直接标出谁已经出门了。

import { useState } from 'react'

import { EXPEDITIONS, EXPEDITION_ORDER, type ExpeditionKind } from '../data/expeditions'
import {
  awayFighterIds,
  checkExpedition,
  projectExpedition,
  type ActiveExpedition,
} from '../domain/progression'
import { useI18n } from '../hooks/useI18n'
import { ludusIssue, ludusText } from '../i18n/glossary/ludus'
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
  const i18n = useI18n()
  const { t, rich, locale } = i18n
  const pct = (x: number) => t('expedition.percent', { n: Math.round(x * 100) })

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
            <h2 className="font-serif text-2xl text-ink-900">{t('expedition.title')}</h2>
            <span className="font-serif text-xs text-ink-500">{t('expedition.cost')}</span>
          </div>

          {/* ── 在外面的队伍 ─────────────────────── */}
          {(save.expeditions?.length ?? 0) > 0 && (
            <div className="mt-4 rounded-sm border border-ink-900/20 px-4 py-2.5">
              <div className="text-[10px] tracking-widest text-ink-500">{t('expedition.out')}</div>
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
                    <span className="font-serif text-lg text-ink-900">
                      {ludusText(locale, 'expedition', k, d.label)}
                    </span>
                    <span className="text-[11px] text-ink-500">
                      {t('expedition.days', { n: d.days })}
                    </span>
                  </div>
                  <p className="mt-1 font-serif text-xs leading-5 text-ink-700">
                    {ludusText(locale, 'expedition', k, d.blurb, 'blurb')}
                  </p>
                  <div className="mt-2 space-y-0.5 text-[11px] tabular-nums text-ink-500">
                    <div>{t('expedition.squad', { n: d.squadSize })}</div>
                    <div>
                      {rich('expedition.risk', {
                        injury: Math.round(d.injuryChance * 100),
                        death: (
                          <span className={d.deathChance > 0 ? 'text-blood-700' : ''}>
                            {pct(d.deathChance)}
                          </span>
                        ),
                      })}
                    </div>
                    {d.captiveChance > 0 && (
                      <div className="text-ink-700">
                        {t('expedition.captive', { n: Math.round(d.captiveChance * 100) })}
                      </div>
                    )}
                    {locked && (
                      <div className="text-blood-700">
                        {t('expedition.needInfluence', { n: d.minInfluence })}
                      </div>
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          {/* ── 挑人 ─────────────────────────────── */}
          <div className="mt-5">
            <div className="flex items-baseline justify-between">
              <span className="text-[10px] tracking-widest text-ink-500">
                {t('expedition.pick', { n: def.squadSize, picked: picked.length })}
              </span>
              <span className="font-serif text-xs text-ink-500">{t('expedition.pickHint')}</span>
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
                      <span className="font-serif text-sm text-ink-900">
                        {i18n.givenName(f.name)}
                      </span>
                      <span className="text-[10px] text-ink-500">
                        {isAway
                          ? t('expedition.away')
                          : hurt
                            ? t('expedition.hurt')
                            : i18n.rare(f.rare)}
                      </span>
                    </div>
                    <div className="text-[10px] text-blood-700">{i18n.nicknameQuoted(f)}</div>
                    <div className="mt-1 grid grid-cols-6 gap-px text-center">
                      {f.properties.map((p, i) => (
                        <span key={i} className="bg-ink-900/5 py-0.5">
                          <span className="block text-[8px] leading-none text-ink-500">
                            {i18n.propertyShort(i)}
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
                {t('expedition.outlook', { day: save.manager.dayIndex + def.days })}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-5 gap-y-0.5 font-serif text-sm tabular-nums text-ink-700">
                <span>{t('expedition.lifestock', { n: outlook.lifestock })}</span>
                <span>{t('expedition.gold', { n: outlook.gold })}</span>
                {outlook.influence > 0 && (
                  <span>{t('expedition.influence', { n: outlook.influence })}</span>
                )}
                {outlook.prestige > 0 && (
                  <span>{t('expedition.prestige', { n: outlook.prestige })}</span>
                )}
                {outlook.captives > 0 && (
                  <span>{t('expedition.captives', { n: outlook.captives.toFixed(1) })}</span>
                )}
              </div>
              <div className="mt-1 text-[11px] text-ink-500">
                {t('expedition.quality', { q: outlook.quality.toFixed(2) })}
                {outlook.captives > 0 && t('expedition.captiveNote')}
              </div>
            </div>
          )}

          {!gate.ok && picked.length > 0 && (
            <p className="mt-2 font-serif text-sm text-blood-700">
              {ludusIssue(locale, gate.issues[0], i18n.givenName)}
            </p>
          )}

          <div className="mt-6 flex justify-end gap-3">
            <Button variant="ghost" onClick={onClose}>
              {t('expedition.cancel')}
            </Button>
            <Button disabled={!gate.ok} onClick={() => onSend(kind, picked)}>
              {t('expedition.send')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function OutRow({ exp, save }: { exp: ActiveExpedition; save: Save }) {
  const { t, locale, givenName } = useI18n()
  const d = EXPEDITIONS[exp.kind]
  const left = exp.returnsDay - save.manager.dayIndex
  const names = exp.fighterIds
    .map((id) => {
      const f = save.fighters.find((x) => x.id === id)
      return f ? givenName(f.name) : t('expedition.unknownName')
    })
    .join(t('expedition.nameSep'))
  return (
    <li className="flex justify-between font-serif text-sm">
      <span className="text-ink-700">
        {ludusText(locale, 'expedition', exp.kind, d.label)} · {names}
      </span>
      <span className="tabular-nums text-ink-900">
        {left <= 0 ? t('expedition.returnsToday') : t('expedition.daysLeft', { n: left })}
      </span>
    </li>
  )
}
