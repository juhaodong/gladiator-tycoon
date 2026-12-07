import type { ReactNode } from 'react'

import type { NarrationActor } from '../domain/combat/narrate'
import { useI18n } from '../hooks/useI18n'
import type { BattleEvent } from '../models/Battle'
import { BattleLog, type CrowdLogLine } from './BattleLog'

/**
 * 手机上叠在 3D 画面上的纪事。
 * 收起（默认）：底部一条半透明字幕，只滚最后两句，左边放播放控制；点字幕展开。
 * 展开：横屏是右侧 28% 侧栏，竖屏是下方 40%。
 * 冲击帧那两帧整块藏起来（hide-on-impact）。
 */
export function CompactBattleLog({
  events,
  actors,
  crowdByIndex,
  portrait,
  open,
  onOpen,
  controls,
}: {
  events: readonly BattleEvent[]
  actors: ReadonlyMap<string, NarrationActor>
  crowdByIndex?: ReadonlyMap<number, CrowdLogLine>
  portrait: boolean
  open: boolean
  onOpen(open: boolean): void
  /** 播放控制；收起时放在字幕条左边，展开时浮在左下 */
  controls?: ReactNode
}) {
  const { t } = useI18n()
  const safe = {
    paddingLeft: 'env(safe-area-inset-left)',
    paddingRight: 'env(safe-area-inset-right)',
    paddingBottom: 'env(safe-area-inset-bottom)',
  }
  if (!open)
    return (
      <div
        className="hide-on-impact absolute inset-x-0 bottom-0 z-20 flex h-[15%] min-h-[52px] items-stretch bg-sand-950/80 backdrop-blur-[2px]"
        style={safe}
      >
        {controls && <div className="flex shrink-0 items-center gap-2 pl-2 pr-1">{controls}</div>}
        <div
          role="button"
          tabIndex={0}
          onClick={() => onOpen(true)}
          onKeyDown={(e) => e.key === 'Enter' && onOpen(true)}
          className="relative flex min-w-0 flex-1 cursor-pointer flex-col justify-end border-l border-bronze-600/30"
        >
          <BattleLog events={events} actors={actors} bare overlay ticker heightClass="h-full" />
          <span className="pointer-events-none absolute right-2 top-0.5 text-[11px] text-ink-300">
            ‹ {t('battle.logShow')}
          </span>
        </div>
      </div>
    )
  return (
    <>
      <aside
        className={`hide-on-impact absolute z-20 flex flex-col bg-sand-950/80 backdrop-blur-[2px] ${
          portrait ? 'inset-x-0 bottom-0 h-[40%]' : 'bottom-0 right-0 top-2 w-[28%] rounded-tl-md'
        }`}
        style={{ paddingRight: safe.paddingRight, paddingBottom: safe.paddingBottom }}
      >
        <button
          onClick={() => onOpen(false)}
          className="self-end px-2 py-1 text-[12px] text-ink-300 hover:text-bronze-400"
        >
          {t('battle.logHide')} ›
        </button>
        <div className="min-h-0 flex-1">
          <BattleLog
            events={events}
            actors={actors}
            crowdByIndex={crowdByIndex}
            bare
            overlay
            heightClass="h-full"
          />
        </div>
      </aside>
      {controls && (
        <div
          className="hide-on-impact absolute bottom-2 left-2 z-20 flex items-center gap-2 rounded-sm border border-bronze-600/35 bg-sand-950/80 px-2 py-1.5"
          style={{
            marginLeft: 'env(safe-area-inset-left)',
            marginBottom: 'env(safe-area-inset-bottom)',
          }}
        >
          {controls}
        </div>
      )}
    </>
  )
}
