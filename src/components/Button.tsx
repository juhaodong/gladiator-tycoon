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
        : 'text-stone-300 hover:text-bronze-400'
  return (
    <button className={`${base} ${palette} ${className}`} {...rest}>
      {children}
    </button>
  )
}
