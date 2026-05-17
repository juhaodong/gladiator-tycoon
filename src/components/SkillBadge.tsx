interface Props {
  name: string
  size?: 'sm' | 'md'
  gifted?: boolean
}

export function SkillBadge({ name, size = 'sm', gifted = false }: Props) {
  const base =
    'inline-block rounded-sm border font-medium tracking-wide whitespace-nowrap'
  const sz = size === 'sm' ? 'px-1.5 py-0.5 text-xs' : 'px-2 py-1 text-sm'
  const color = gifted
    ? 'border-bronze-400 bg-bronze-600/30 text-bronze-400'
    : 'border-stone-600 bg-stone-800 text-stone-200'
  return <span className={`${base} ${sz} ${color}`}>{name}</span>
}
