// 赛季落幕：元老院的评级、这一季的流水、挂上传奇墙的人、三选一的赏赐。
// 第 30 天收工后回到主页时弹出；挑了赏赐才关。docs/06 §6。

import { useState } from 'react'

import { SEASON_BOON_ORDER, type SeasonBoonId } from '../data/season'
import { boonAmount, seasonScale } from '../domain/progression'
import { fighterRecord } from '../models/Fighter'
import type { SeasonRecord } from '../models/Save'
import { useI18n } from '../hooks/useI18n'
import type { MessageKey } from '../i18n'
import { Button } from './Button'
import { FighterAvatar } from './FighterAvatar'

interface Props {
  record: SeasonRecord
  onClaim(boon: SeasonBoonId): void
}

/** 评级印章的颜色：S/A 金，B/C 钴蓝，D/F 朱红 */
const RATING_TONE: Record<SeasonRecord['rating'], string> = {
  S: 'from-gold-200 to-gold-500 text-night-950',
  A: 'from-gold-300 to-gold-600 text-night-950',
  B: 'from-cobalt-300 to-cobalt-600 text-white',
  C: 'from-cobalt-400 to-cobalt-700 text-white',
  D: 'from-verm-400 to-verm-700 text-white',
  F: 'from-night-600 to-night-800 text-ink-700',
}

export function SeasonReviewDialog({ record, onClaim }: Props) {
  const i18n = useI18n()
  const { t } = i18n
  const [pick, setPick] = useState<SeasonBoonId>('grant')
  const next = seasonScale(record.season + 1)
  const champ = record.champion
  const finaleKey = record.finale ?? 'none'

  const stats: [string, string][] = [
    ['prestige', `+${record.prestige.toLocaleString()}`],
    ['fights', String(record.fights)],
    ['wins', String(record.wins)],
    ['purse', record.purse.toLocaleString()],
    ['fallen', String(record.fallen)],
    ['finale', t(`season.finale.${finaleKey}` as MessageKey)],
  ]

  return (
    <div className="fixed inset-0 z-[72] grid place-items-center overflow-y-auto bg-night-950/85 px-4 py-8 backdrop-blur-sm">
      <div className="relative w-full max-w-3xl overflow-hidden parchment cut-card [--cut:18px] shadow-2xl shadow-black/80">
        <div className="h-1.5 bg-gradient-to-r from-cobalt-500 via-gold-400 to-cobalt-500" />

        <div className="flex items-start gap-6 px-8 pt-6">
          <div className="min-w-0 flex-1">
            <div className="kicker text-[11px] text-gold-400">{t('season.kicker')}</div>
            <h2 className="title-hero text-3xl">{t('season.title', { n: record.season })}</h2>
            <p className="mt-1 text-xs text-ink-500">{t('season.subtitle')}</p>
          </div>
          {/* 评级印章 */}
          <div className="flex flex-col items-center">
            <div
              className={`cut grid h-20 w-20 place-items-center bg-gradient-to-br [--cut:12px] ${RATING_TONE[record.rating]} animate-[storyIn_.4s_ease-out]`}
            >
              <span className="num text-5xl font-extrabold leading-none">{record.rating}</span>
            </div>
            <span className="mt-1 text-[11px] tracking-widest text-ink-500">
              {t('season.ratingLabel')}
            </span>
            <span className="text-xs font-bold text-gold-200">
              {t(`season.ratings.${record.rating}` as MessageKey)}
            </span>
          </div>
        </div>

        <div className="rule-bronze mx-8 mt-4" />

        <div className="grid gap-5 px-8 py-5 md:grid-cols-[1fr_220px]">
          <dl className="grid grid-cols-3 gap-2">
            {stats.map(([k, v]) => (
              <div key={k} className="tablet cut-card px-3 py-2 [--cut:8px]">
                <dt className="text-[11px] text-ink-500">{t(`season.stats.${k}` as MessageKey)}</dt>
                <dd className="num text-xl text-white">{v}</dd>
              </div>
            ))}
          </dl>

          {/* 传奇墙 */}
          <div className="tablet cut-card flex flex-col items-center px-3 py-3 text-center [--cut:10px]">
            <div className="kicker text-[11px] text-gold-400">{t('season.wall')}</div>
            {champ ? (
              <>
                <FighterAvatar fighter={champ} size={72} className="mt-2" />
                <div className="mt-1 font-serif text-sm font-semibold text-gold-200">
                  {i18n.fullName(champ)}
                </div>
                <div className="text-[11px] text-ink-500">
                  {i18n.culture(champ.cultureName)} · {i18n.rare(champ.rare)}
                </div>
                <div className="num text-xs text-ink-700">
                  {t('season.record', { ...fighterRecord(champ) })}
                </div>
              </>
            ) : (
              <p className="mt-4 font-serif text-xs text-ink-500">{t('season.wallNone')}</p>
            )}
          </div>
        </div>

        <div className="px-8">
          <div className="text-sm font-black tracking-wide text-gold-200">
            {t('season.boonsTitle')}
          </div>
          <div className="mt-2 grid gap-2 md:grid-cols-3">
            {SEASON_BOON_ORDER.map((b) => (
              <button
                key={b}
                onClick={() => setPick(b)}
                className={`cut-card px-4 py-3 text-left transition [--cut:10px] ${
                  pick === b
                    ? 'bg-gradient-to-br from-gold-400/30 to-gold-600/20 ring-2 ring-gold-400'
                    : 'tablet hover:ring-1 hover:ring-gold-400/50'
                }`}
              >
                <div className="font-black text-white">
                  {t(`season.boons.${b}.name` as MessageKey)}
                </div>
                <div className="num mt-0.5 text-sm text-gold-300">
                  {t(`season.boons.${b}.desc` as MessageKey, {
                    n: boonAmount(b, record.rating),
                  })}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-4 border-t border-cobalt-500/20 px-8 py-4">
          <p className="text-xs text-ink-500">
            {t('season.next', {
              n: record.season + 1,
              p: next.power.toFixed(2),
              g: next.gold.toFixed(2),
            })}
          </p>
          <Button onClick={() => onClaim(pick)}>{t('season.claim')}</Button>
        </div>
      </div>
    </div>
  )
}
