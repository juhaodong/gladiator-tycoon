// 军令的文案与配色 helper（组件在 Tactic.tsx）。数字全部从 data/tactics.ts 读。

import { GAME_CONSTANTS } from '../../data/constants'
import { getTactic, type TacticId } from '../../data/tactics'
import type { I18n } from '../../hooks/useI18n'
import type { MessageKey } from '../../i18n'

export function tacticName(i18n: I18n, id: TacticId): string {
  return i18n.t(`tactic.names.${id}` as MessageKey)
}

export function tacticDesc(i18n: I18n, id: TacticId): string {
  return i18n.t(`tactic.desc.${id}` as MessageKey)
}

function signed(n: number, unit = ''): string {
  if (n === 0) return '±0'
  return `${n > 0 ? '+' : '−'}${Math.abs(n)}${unit}`
}

/** 「伤害 +10% · 闪避 −3 · …」那一行 */
export function tacticStats(i18n: I18n, id: TacticId): string {
  const d = getTactic(id)
  const hp = id === 'standard' ? GAME_CONSTANTS.SURRENDER_HP_THRESHOLD : d.surrenderHp
  return i18n.t('tactic.stats', {
    dmg: signed(Math.round((d.damageMult - 1) * 100), '%'),
    evade: signed(d.evade),
    move: signed(d.move),
    yield:
      d.surrender === 'never'
        ? i18n.t('tactic.never')
        : i18n.t('tactic.yieldAt', { n: Math.round(hp * 100) }),
    mood: signed(d.crowdMood),
    prestige: `${d.prestigeMult}`,
  })
}

/** 令的颜色：死斗 / 强攻 偏红，稳守 / 见好就收 偏蓝，其余金 */
export function tacticTone(id: TacticId): string {
  switch (id) {
    case 'deathmatch':
      return 'bg-verm-500 text-white shadow-[0_0_10px_rgba(232,52,58,.55)]'
    case 'aggressive':
      return 'bg-verm-700 text-white'
    case 'defensive':
    case 'cautious':
      return 'bg-cobalt-500 text-white'
    case 'skirmish':
      return 'bg-gold-600 text-night-950'
    default:
      return 'bg-night-950/70 text-ink-700'
  }
}
