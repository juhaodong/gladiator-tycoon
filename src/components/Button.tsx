import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost'
  children: ReactNode
}

export function Button({ variant = 'primary', className = '', children, ...rest }: Props) {
  const base =
    'inline-flex items-center justify-center rounded-sm px-4 py-2 font-medium tracking-wide transition disabled:cursor-not-allowed disabled:opacity-40'
  const palette =
    variant === 'primary'
      ? 'bg-bronze-600 text-parchment-50 hover:bg-bronze-400'
      : variant === 'secondary'
        ? 'border border-bronze-600 text-bronze-400 hover:bg-bronze-600/20'
        : // ghost 原本是 text-stone-300 —— 浅色字，在羊皮纸对话框上等于隐形，
          // 而对话框正是它主要出现的地方。改成青铜描边：深浅两种底上都读得出。
          'border border-bronze-600/45 text-bronze-600 hover:border-bronze-600 hover:bg-bronze-600/12'
  return (
    <button className={`${base} ${palette} ${className}`} {...rest}>
      {children}
    </button>
  )
}
