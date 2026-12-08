// 经理手册：院子里的规矩（随时能翻），外加演过的剧情（能重读）。
// 老教头的提示只说一次；说过的东西都能在这里找回来。

import { useState } from 'react'

import type { SeasonRating } from '../data/season'
import { ENDING_PAIRS, type StoryBeatDef } from '../data/story'
import { useI18n } from '../hooks/useI18n'
import type { MessageKey } from '../i18n'
import { fighterRecord, type Fighter } from '../models/Fighter'
import { Button } from './Button'
import { FighterAvatar } from './FighterAvatar'

/** 手册的章节顺序：先讲一天怎么过，再讲钱，最后讲怎么输 */
const HANDBOOK_SECTIONS = [
  'loop',
  'matches',
  'hosting',
  'training',
  'injury',
  'food',
  'roster',
  'economy',
  'season',
  'debt',
] as const

const ENDINGS = new Set<string>(ENDING_PAIRS.flat())

/** 往事按季分章；章内结局放最后（表里结局排在最前，是为了演的优先级） */
function chapters(tales: readonly StoryBeatDef[]): [number, StoryBeatDef[]][] {
  const by = new Map<number, StoryBeatDef[]>()
  for (const b of tales) {
    const n = b.season ?? 1
    by.set(n, [...(by.get(n) ?? []), b])
  }
  return [...by.entries()]
    .sort(([a], [b]) => a - b)
    .map(([n, list]) => [
      n,
      [...list.filter((b) => !ENDINGS.has(b.id)), ...list.filter((b) => ENDINGS.has(b.id))],
    ])
}

type Tab = 'rules' | 'story' | 'legend'
const TAB_LABEL: Record<Tab, MessageKey> = {
  rules: 'handbook.rulesTab',
  story: 'handbook.storyTab',
  legend: 'handbook.legendTab',
}

interface Props {
  /** 演过的剧情段落（只列 tale，提示的内容已经在规矩里了） */
  seen: readonly StoryBeatDef[]
  /** 传奇墙：每季的头牌，新的在前 */
  legends: readonly { season: number; rating: SeasonRating; fighter: Fighter }[]
  onReplay(beat: StoryBeatDef): void
  onClose(): void
}

export function Handbook({ seen, legends, onReplay, onClose }: Props) {
  const i18n = useI18n()
  const { t } = i18n
  const [tab, setTab] = useState<Tab>('rules')
  const tales = seen.filter((b) => b.kind === 'tale')

  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-center bg-night-950/80 px-4 py-8 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-4xl flex-col overflow-hidden parchment cut-card [--cut:18px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 bg-gradient-to-r from-cobalt-500 via-gold-400 to-cobalt-500" />
        <div className="flex items-end justify-between gap-4 px-8 pt-6">
          <div>
            <div className="kicker text-[11px] text-gold-400">{t('handbook.kicker')}</div>
            <h2 className="title-hero text-3xl">{t('handbook.title')}</h2>
            <p className="mt-1 text-xs text-ink-500">{t('handbook.subtitle')}</p>
          </div>
          <div className="flex gap-1">
            {(['rules', 'story', 'legend'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`cut px-5 py-1.5 text-sm font-black [--cut:8px] ${
                  tab === k
                    ? 'bg-gradient-to-r from-gold-400 to-gold-600 text-night-950'
                    : 'bg-night-950/60 text-ink-700 hover:text-white'
                }`}
              >
                {t(TAB_LABEL[k])}
              </button>
            ))}
          </div>
        </div>
        <div className="rule-bronze mx-8 mt-4" />

        <div className="min-h-0 flex-1 overflow-y-auto px-8 py-5">
          {tab === 'rules' ? (
            <div className="grid gap-4 md:grid-cols-2">
              {HANDBOOK_SECTIONS.map((id) => (
                <section key={id} className="tablet cut-card px-5 py-4 [--cut:12px]">
                  <h3 className="text-base font-black tracking-wide text-gold-200">
                    {t(`handbook.sections.${id}.title` as MessageKey)}
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-6 text-ink-700">
                    {t(`handbook.sections.${id}.body` as MessageKey)}
                  </p>
                </section>
              ))}
            </div>
          ) : tab === 'legend' ? (
            legends.length === 0 ? (
              <p className="py-12 text-center font-serif text-sm text-ink-500">
                {t('handbook.noLegend')}
              </p>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                {legends.map((l) => (
                  <li
                    key={l.season}
                    className="tablet cut-card flex items-center gap-3 px-4 py-3 [--cut:10px]"
                  >
                    <FighterAvatar fighter={l.fighter} size={56} />
                    <div className="min-w-0">
                      <div className="kicker text-[10px] text-gold-400">
                        {t('handbook.legendLine', { season: l.season, rating: l.rating })}
                      </div>
                      <div className="truncate font-serif text-sm font-semibold text-gold-200">
                        {i18n.fullName(l.fighter)}
                      </div>
                      <div className="num text-[11px] text-ink-500">
                        {t('season.record', { ...fighterRecord(l.fighter) })}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : tales.length === 0 ? (
            <p className="py-12 text-center font-serif text-sm text-ink-500">
              {t('handbook.noStory')}
            </p>
          ) : (
            <div className="space-y-5">
              {chapters(tales).map(([n, list]) => (
                <section key={n}>
                  <h3 className="mb-2 text-sm font-black tracking-wide text-gold-200">
                    {t(`handbook.chapter.${n}` as MessageKey)}
                  </h3>
                  <ol className="space-y-2">
                    {list.map((b, i) => (
                      <li
                        key={b.id}
                        className="tablet flex items-center gap-4 cut-card px-5 py-3 [--cut:10px]"
                      >
                        <span className="num w-8 text-2xl text-gold-400">{i + 1}</span>
                        <p className="min-w-0 flex-1 truncate font-serif text-sm text-ink-700">
                          {t(`tale.beats.${b.id}.l1` as MessageKey)}
                        </p>
                        <Button variant="ghost" onClick={() => onReplay(b)}>
                          {t('handbook.replay')}
                        </Button>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-cobalt-500/20 px-8 py-3">
          <Button variant="secondary" onClick={onClose}>
            {t('handbook.close')}
          </Button>
        </div>
      </div>
    </div>
  )
}
