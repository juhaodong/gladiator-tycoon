// 剧情 / 老教头提示的对话框：JRPG 式，立绘站在一边，底下一条台词框。
//
// 剧情和教学共用它 —— 教你怎么玩的人就是院子里的老教头，不是系统弹窗。
// 一句一句点过去；最后一句的按钮可以顺手把人送去该去的地方（市场 / 训练所）。

import { useState } from 'react'

import { SPEAKER_ART, SPEAKER_RIGHT, type StoryBeatDef } from '../data/story'
import { useI18n } from '../hooks/useI18n'
import type { MessageKey } from '../i18n'
import { Button } from './Button'

/** 台词的引号按语言来 */
const QUOTES: Record<string, readonly [string, string]> = {
  zh: ['「', '」'],
  en: ['“', '”'],
  de: ['„', '“'],
}

interface Props {
  beat: StoryBeatDef
  /** 演完（或跳过）。go = 玩家点了「去市场 / 去训练所」 */
  onDone(go?: StoryBeatDef['go']): void
}

/** 换一段要从第一句开始：调用方给 key={beat.id}，组件随之重建 */
export function StoryDialog({ beat, onDone }: Props) {
  const { t, locale } = useI18n()
  const [qo, qc] = QUOTES[locale]
  const [i, setI] = useState(0)

  const speaker = beat.speakers[i]
  const last = i === beat.speakers.length - 1
  const line = t(`tale.beats.${beat.id}.l${i + 1}` as MessageKey)
  const narrator = speaker === 'narrator'
  const art = narrator ? undefined : SPEAKER_ART[speaker]
  // 对头和外人（鲁弗斯、奥鲁斯）站右边、面朝左；自己人站左边
  const right = SPEAKER_RIGHT.includes(speaker)
  const next = () => (last ? onDone() : setI((n) => n + 1))

  return (
    <div
      className="fixed inset-0 z-[75] overflow-hidden bg-gradient-to-b from-night-950/55 via-night-950/70 to-night-950/95"
      onClick={next}
      role="dialog"
      aria-label={t(`tale.kind.${beat.kind}` as MessageKey)}
    >
      {art && (
        // 翻转放在外层：内层的淡入动画会覆盖 transform
        <div
          className={`pointer-events-none absolute bottom-0 ${right ? 'right-[4vw] -scale-x-100' : 'left-[4vw]'}`}
        >
          <img
            key={speaker}
            src={art}
            alt=""
            draggable={false}
            className="h-[86vh] max-h-[860px] select-none drop-shadow-[0_0_40px_rgba(0,0,0,.6)] animate-[storyIn_.28s_ease-out]"
          />
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 px-6 pb-6">
        <div
          className="relative mx-auto max-w-5xl cut-card bg-gradient-to-b from-night-800/95 to-night-950/97 px-9 pb-5 pt-7 shadow-[inset_0_2px_0_var(--color-gold-400),0_-10px_40px_rgba(0,0,0,.5)] [--cut:18px]"
          onClick={(e) => {
            e.stopPropagation()
            next()
          }}
        >
          <div className="absolute right-8 top-3 kicker text-[12px] text-ink-500">
            {t(`tale.kind.${beat.kind}` as MessageKey)} · {i + 1}/{beat.speakers.length}
          </div>

          {!narrator && (
            <div className="-mt-12 mb-3 inline-flex items-baseline gap-3 cut bg-gradient-to-r from-gold-400 to-gold-600 px-6 py-1.5 [--cut:10px]">
              <span className="text-lg font-black tracking-wider text-night-950">
                {t(`tale.speakers.${speaker}` as MessageKey)}
              </span>
              <span className="text-[13px] font-bold text-night-900/75">
                {t(`tale.roles.${speaker}` as MessageKey)}
              </span>
            </div>
          )}

          <p
            key={i}
            className={`min-h-[4.5rem] animate-[storyIn_.22s_ease-out] text-[17px] leading-8 ${
              narrator ? 'text-center font-serif italic text-gold-200' : 'text-parchment-50'
            }`}
          >
            {narrator ? line : `${qo}${line}${qc}`}
          </p>

          <div className="mt-3 flex items-center justify-between gap-3">
            <button
              onClick={(e) => {
                e.stopPropagation()
                onDone()
              }}
              className="text-xs text-ink-500 underline decoration-dotted underline-offset-2 hover:text-gold-300"
            >
              {t('tale.skip')}
            </button>

            <div className="flex items-center gap-3">
              {last && beat.reward?.influence && (
                <span className="num text-sm text-gold-300">
                  {t('tale.reward', { n: beat.reward.influence })}
                </span>
              )}
              {last && beat.reward?.gold && (
                <span className="num text-sm text-gold-300">
                  {t('tale.rewardGold', { n: beat.reward.gold })}
                </span>
              )}
              {last && beat.go && (
                <Button
                  variant="secondary"
                  onClick={(e) => {
                    e.stopPropagation()
                    onDone(beat.go)
                  }}
                >
                  {t(`tale.go.${beat.go}` as MessageKey)}
                </Button>
              )}
              <Button
                onClick={(e) => {
                  e.stopPropagation()
                  next()
                }}
              >
                {last ? t('tale.done') : `${t('tale.next')} ▸`}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
