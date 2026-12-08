// 手机竖屏进战斗时盖的一层提示：把手机横过来（横屏一屏看全场）。
// 底下留一个「继续竖屏看」——点了就收起，沿用竖屏取景。
// 安卓全屏时可以锁横屏（screen.orientation.lock），锁不上就算了；iOS 网页锁不了，只靠这层提示。

import { useI18n } from '../hooks/useI18n'

export function RotatePrompt({ onKeep }: { onKeep: () => void }) {
  const { t } = useI18n()
  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-5 bg-sand-950/90 px-8 text-center backdrop-blur-sm">
      <svg
        viewBox="0 0 64 64"
        className="h-20 w-20 animate-[phone-tilt_2.4s_ease-in-out_infinite] text-bronze-400"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        {/* 手机 */}
        <rect x="22" y="10" width="20" height="36" rx="3" />
        <line x1="29" y1="41" x2="35" y2="41" />
        {/* 旋转箭头 */}
        <path d="M50 30 a18 18 0 0 1 -12 22" />
        <path d="M36 48 l2 4 4 -2" />
      </svg>
      <div className="font-serif text-xl tracking-widest text-parchment-100">
        {t('battle.rotateTitle')}
      </div>
      <div className="text-sm text-ink-300">{t('battle.rotateHint')}</div>
      <button
        onClick={onKeep}
        className="mt-4 text-xs text-ink-300 underline decoration-dotted hover:text-bronze-400"
      >
        {t('battle.rotateKeep')}
      </button>
    </div>
  )
}
