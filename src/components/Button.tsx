import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost'
  children: ReactNode
}

export function Button({ variant = 'primary', className = '', children, ...rest }: Props) {
  // 平行四边形切角按钮：primary 朱红（行动）、secondary 钴蓝、ghost 金边
  const base =
    'cut inline-flex items-center justify-center px-5 py-2 font-black tracking-wider transition disabled:cursor-not-allowed disabled:opacity-40 disabled:saturate-50'
  const palette =
    variant === 'primary' ? 'btn-verm' : variant === 'secondary' ? 'btn-cobalt' : 'btn-gold-ghost'
  return (
    <button className={`${base} ${palette} ${className}`} {...rest}>
      {children}
    </button>
  )
}
