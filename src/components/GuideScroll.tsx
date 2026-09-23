// 院子里钉着的那卷单子：新玩家的前四步。
//
// 三条克制：
//   1. **不挡路** —— 一卷小纸，不是遮住半屏的引导蒙层。玩家想乱逛就让他逛
//   2. **不催** —— 只高亮"下一步"，做完自己打勾；跳着做也不会骂人
//   3. **会退场** —— 四步做完变成一句道别，再点一下就永久收起
//
// 进度从存档推导（domain/progression/guide.ts），所以读档、换设备、
// 中途重开都不会出现"已经有三个斗士了还催你去招人"。

import { useState } from 'react'

import type { GuideProgress } from '../domain/progression/guide'
import { useI18n } from '../hooks/useI18n'

interface Props {
  progress: GuideProgress
  /** 玩家点了"不用了" */
  onDismiss(): void
}

export function GuideScroll({ progress, onDismiss }: Props) {
  const [open, setOpen] = useState(true)
  const { steps, current, doneCount, allDone } = progress
  const { t } = useI18n()

  return (
    // 摆在今日赛程那一排里，和名帖并列 —— 玩家找"今天该干嘛"就是在看这一排
    <div className="flex w-60 shrink-0 flex-col overflow-hidden rounded-sm bg-parchment-100/95 shadow-lg shadow-black/50 backdrop-blur-sm">
      <div className="h-1 bg-gradient-to-r from-bronze-600 via-bronze-400 to-bronze-600" />

      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-baseline justify-between px-3 py-2 text-left"
      >
        <span className="font-serif text-sm tracking-wide text-ink-900">
          {allDone ? t('guide.doneTitle') : t('guide.title')}
        </span>
        <span className="text-[10px] tabular-nums text-ink-500">
          {doneCount}/{steps.length} {open ? '▾' : '▸'}
        </span>
      </button>

      {/* 限高：英 / 德的步骤说明更长，撑高这一行会把上面的赛程开关顶到左侧去处栏上 */}
      {open && (
        <div className="max-h-48 overflow-y-auto px-3 pb-3">
          {allDone ? (
            <p className="font-serif text-[12px] leading-5 text-ink-700">{t('guide.doneText')}</p>
          ) : (
            <ol className="space-y-1.5">
              {steps.map((s) => {
                const isCurrent = s.id === current?.id
                return (
                  <li key={s.id}>
                    <div
                      className={`flex items-start gap-1.5 text-[12px] leading-5 ${
                        s.done
                          ? 'text-ink-300 line-through'
                          : isCurrent
                            ? 'text-ink-900'
                            : 'text-ink-500'
                      }`}
                    >
                      <span className={s.done ? 'text-bronze-600' : 'text-ink-300'}>
                        {s.done ? '✓' : '·'}
                      </span>
                      <span className={isCurrent ? 'font-semibold' : ''}>
                        {t(`guide.steps.${s.id}.title`)}
                      </span>
                    </div>
                    {/* 只把"当前这一步"讲透，其余留一行标题就够 */}
                    {isCurrent && (
                      <div className="mt-0.5 ml-4 space-y-0.5">
                        <p className="font-serif text-[11px] leading-4 text-ink-700">
                          {t(`guide.steps.${s.id}.why`)}
                        </p>
                        <p className="text-[10px] text-blood-700">
                          → {t(`guide.steps.${s.id}.where`)}
                        </p>
                      </div>
                    )}
                  </li>
                )
              })}
            </ol>
          )}

          <button
            onClick={onDismiss}
            className="mt-2 text-[10px] text-ink-500 underline decoration-dotted underline-offset-2 hover:text-blood-700"
          >
            {allDone ? t('guide.dismissDone') : t('guide.dismiss')}
          </button>
        </div>
      )}
    </div>
  )
}
