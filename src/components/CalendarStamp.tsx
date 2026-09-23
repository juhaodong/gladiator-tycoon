// 顶中的日子。**它本身就是日历入口。**
//
// 上一版左边栏有一枚「日历 · 第 20 / 30 天」的按钮，而顶中另有一个
// 「第 20 天」的纯展示块 —— 同一件事说了两遍，还占了两个位置。
// 日子就是日历，所以合成一个：点它进赛季日历。

import { useI18n } from '../hooks/useI18n'

interface Props {
  seasonDay: number
  season: number
  seasonDays: number
  onOpen: () => void
}

export function CalendarStamp({ seasonDay, season, seasonDays, onOpen }: Props) {
  // 赛季走了多少 —— 底下那道青铜细线就是进度条
  const pct = Math.min(100, Math.round((seasonDay / seasonDays) * 100))
  const { t } = useI18n()

  return (
    <button
      onClick={onOpen}
      title={t('stamp.title', { season, day: seasonDay, days: seasonDays })}
      className="group absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-sm px-4 pb-1.5 pt-1 text-center transition hover:bg-sand-950/60"
    >
      <div className="flex items-center justify-center gap-2">
        <span className="text-bronze-400/55 transition group-hover:text-bronze-400">
          <FastiGlyph />
        </span>
        <span className="font-serif text-3xl tracking-wider text-bronze-400 drop-shadow-[0_2px_6px_rgba(0,0,0,.95)]">
          {t('stamp.day', { n: seasonDay })}
        </span>
      </div>
      <div className="text-[10px] uppercase tracking-[0.3em] text-ink-300/70">
        {t('stamp.season', { season, days: seasonDays })}
      </div>
      {/* 赛季进度。终局赛在第 30 天，所以「还剩多少」是要一直看得见的。 */}
      <div className="mx-auto mt-1 h-px w-28 bg-bronze-600/25">
        <div className="h-px bg-bronze-400/70" style={{ width: `${pct}%` }} />
      </div>
    </button>
  )
}

/** 罗马历板（fasti）：一块刻着格子的石板。 */
function FastiGlyph() {
  const stroke = {
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="1.5" {...stroke} />
      <path d="M3.5 9.5h17" {...stroke} />
      <path d="M8 3.5V6M16 3.5V6" {...stroke} />
      <path d="M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01" {...stroke} />
    </svg>
  )
}
