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
  /** 这一季净挣的声望与当前评级（赛季落幕按它评） */
  seasonPrestige?: number
  rating?: string
  onOpen: () => void
}

export function CalendarStamp({
  seasonDay,
  season,
  seasonDays,
  seasonPrestige,
  rating,
  onOpen,
}: Props) {
  // 赛季走了多少 —— 底下那道青铜细线就是进度条
  const pct = Math.min(100, Math.round((seasonDay / seasonDays) * 100))
  const { t } = useI18n()

  return (
    <button
      onClick={onOpen}
      title={t('stamp.title', { season, day: seasonDay, days: seasonDays })}
      className="group absolute left-1/2 top-3 z-20 -translate-x-1/2 px-4 pb-1.5 pt-1 text-center max-md:static max-md:ml-auto max-md:translate-x-0 max-md:p-0"
    >
      <div className="flex items-baseline justify-center gap-2">
        <span className="kicker text-xl text-gold-400">DAY</span>
        <span className="num text-5xl max-md:text-3xl font-extrabold leading-none text-white drop-shadow-[0_0_18px_rgba(47,107,255,.85)] transition group-hover:text-gold-200">
          {String(seasonDay).padStart(2, '0')}
        </span>
      </div>
      <div className="mt-0.5 text-[13px] tracking-[0.2em] text-ink-500 max-md:hidden">
        {t('stamp.season', { season, days: seasonDays })}
      </div>
      {rating && (
        <div className="text-[11px] tracking-wider text-gold-300 max-md:hidden">
          {t('season.stamp', { p: seasonPrestige ?? 0, r: rating })}
        </div>
      )}
      {/* 赛季进度。终局赛在第 30 天，所以「还剩多少」是要一直看得见的。 */}
      <div className="cut mx-auto mt-1 h-1.5 w-32 bg-night-700 [--cut:3px]">
        <div
          className="h-full bg-gradient-to-r from-cobalt-500 to-gold-400"
          style={{ width: `${pct}%` }}
        />
      </div>
    </button>
  )
}
