// 经理手册：院子里的规矩（随时能翻），外加演过的剧情（能重读）。
// 老教头的提示只说一次；说过的东西都能在这里找回来。

import { useState } from 'react'

import type { StoryBeatDef } from '../data/story'
import { useI18n } from '../hooks/useI18n'
import type { MessageKey } from '../i18n'
import { Button } from './Button'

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
  'debt',
] as const

interface Props {
  /** 演过的剧情段落（只列 tale，提示的内容已经在规矩里了） */
  seen: readonly StoryBeatDef[]
  onReplay(beat: StoryBeatDef): void
  onClose(): void
}

export function Handbook({ seen, onReplay, onClose }: Props) {
  const { t } = useI18n()
  const [tab, setTab] = useState<'rules' | 'story'>('rules')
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
            <div className="kicker text-[13px] text-gold-400">{t('handbook.kicker')}</div>
            <h2 className="title-hero text-3xl">{t('handbook.title')}</h2>
            <p className="mt-1 text-xs text-ink-500">{t('handbook.subtitle')}</p>
          </div>
          <div className="flex gap-1">
            {(['rules', 'story'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`cut px-5 py-1.5 text-sm font-black [--cut:8px] ${
                  tab === k
                    ? 'bg-gradient-to-r from-gold-400 to-gold-600 text-night-950'
                    : 'bg-night-950/60 text-ink-700 hover:text-white'
                }`}
              >
                {t(k === 'rules' ? 'handbook.rulesTab' : 'handbook.storyTab')}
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
                  <p className="mt-1.5 text-[14px] leading-6 text-ink-700">
                    {t(`handbook.sections.${id}.body` as MessageKey)}
                  </p>
                </section>
              ))}
            </div>
          ) : tales.length === 0 ? (
            <p className="py-12 text-center font-serif text-sm text-ink-500">
              {t('handbook.noStory')}
            </p>
          ) : (
            <ol className="space-y-2">
              {tales.map((b, i) => (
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
