import type { RareType } from '../../data/rares'
import { useI18n } from '../../hooks/useI18n'
import { rarityStyle } from './rarity'

/** 斜角稀有度标签：星数 + 稀有度名 */
export function RarityBadge({ rare, className = '' }: { rare: RareType; className?: string }) {
  const i18n = useI18n()
  const st = rarityStyle(rare)
  return (
    <span
      className={`cut inline-flex shrink-0 items-center gap-1 px-3 py-0.5 text-[11px] font-black tracking-wider [--cut:6px] ${st.badge} ${className}`}
    >
      <span className="text-[10px] tracking-[-0.1em]">{'★'.repeat(st.stars)}</span>
      {i18n.rare(rare)}
    </span>
  )
}
