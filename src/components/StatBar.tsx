interface Props {
  label: string
  value: number
  max?: number
  color?: string
}

export function StatBar({ label, value, max = 40, color = 'bg-bronze-600' }: Props) {
  const ratio = Math.min(1, Math.max(0, value / max))
  return (
    <div className="flex items-center gap-2">
      <span className="w-10 text-xs text-stone-400">{label}</span>
      <div className="relative h-3 flex-1 overflow-hidden rounded-sm bg-stone-800">
        <div
          className={`absolute top-0 left-0 h-full ${color}`}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      <span className="w-8 text-right text-sm text-stone-200 tabular-nums">{value}</span>
    </div>
  )
}
