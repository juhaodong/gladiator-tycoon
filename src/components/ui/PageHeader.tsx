// 子页面的顶栏：左边斜切的返回键，英文小标 + 中文大标题，右边放这页要看的数字。
import type { ReactNode } from 'react'

import { useI18n } from '../../hooks/useI18n'

interface Props {
  kicker: string
  title: string
  sub?: string
  onBack: () => void
  backLabel?: string
  right?: ReactNode
}

export function PageHeader({ kicker, title, sub, onBack, backLabel, right }: Props) {
  const { t } = useI18n()
  return (
    <header className="relative flex items-center gap-6 border-b border-cobalt-500/40 pb-4 max-md:flex-wrap max-md:gap-x-3 max-md:gap-y-2 max-md:pb-3">
      <button
        onClick={onBack}
        className="cut shrink-0 bg-night-800/90 px-5 py-2 max-md:px-3 text-sm font-black text-white shadow-[inset_0_0_0_1px_rgba(91,140,255,.6)] transition hover:bg-cobalt-500"
      >
        {backLabel ?? t('common.back')}
      </button>
      <div className="min-w-0 max-md:flex-1">
        <div className="flex items-baseline gap-3 max-md:flex-col max-md:gap-0">
          <span className="kicker text-lg text-gold-400 max-md:text-xs">{kicker}</span>
          <h1 className="title-hero truncate text-3xl max-md:text-2xl">{title}</h1>
        </div>
        {sub && (
          <p className="mt-0.5 text-xs tracking-[0.2em] text-ink-500 max-md:tracking-normal">
            {sub}
          </p>
        )}
      </div>
      {right && (
        <div className="ml-auto flex shrink-0 items-center gap-2 max-md:w-full max-md:justify-end">
          {right}
        </div>
      )}
      <span className="absolute -bottom-px left-0 h-[2px] w-40 bg-gold-400" />
    </header>
  )
}

/** 顶栏右边的数字药丸 */
export function HeaderPill({
  label,
  value,
  tone = 'text-white',
}: {
  label: string
  value: ReactNode
  tone?: string
}) {
  return (
    <div className="cut bg-night-800/90 py-1.5 pl-4 pr-5 text-right leading-tight shadow-[inset_0_0_0_1px_rgba(91,140,255,.45)]">
      <div className="text-[10px] tracking-[0.16em] text-ink-500">{label}</div>
      <div className={`num text-2xl leading-none ${tone}`}>{value}</div>
    </div>
  )
}
