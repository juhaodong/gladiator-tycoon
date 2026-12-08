// 战前军令：点将行里的选令按钮、对手卡上的令牌、百科里的数字行。共用一套。
// 数字全部从 data/tactics.ts 读，文案只描述取舍。docs/02 §9.1

import { TACTIC_ORDER, type TacticId } from '../../data/tactics'
import type { I18n } from '../../hooks/useI18n'
import { tacticDesc, tacticName, tacticStats, tacticTone } from './tacticText'

/** 小令牌：对手卡、结算里用 */
export function TacticTag({
  i18n,
  id,
  className = '',
}: {
  i18n: I18n
  id: TacticId
  className?: string
}) {
  return (
    <span
      title={tacticDesc(i18n, id)}
      className={`cut inline-block whitespace-nowrap px-2 py-0.5 text-[12px] font-black [--cut:5px] ${tacticTone(id)} ${className}`}
    >
      {tacticName(i18n, id)}
    </span>
  )
}

/** 一排选令按钮 + 选中那道令的说明 */
export function TacticPicker({
  i18n,
  value,
  onPick,
}: {
  i18n: I18n
  value: TacticId
  onPick(id: TacticId): void
}) {
  return (
    <div>
      <div className="flex flex-wrap gap-1">
        {TACTIC_ORDER.map((id) => {
          const on = id === value
          return (
            <button
              key={id}
              type="button"
              onClick={() => onPick(id)}
              title={tacticDesc(i18n, id)}
              className={`cut px-2.5 py-1 text-[13px] font-black transition [--cut:5px] ${
                on
                  ? tacticTone(id === 'standard' ? 'skirmish' : id)
                  : 'bg-night-950/50 text-ink-600 hover:bg-night-950/80 hover:text-white'
              }`}
            >
              {tacticName(i18n, id)}
            </button>
          )
        })}
      </div>
      <p className="mt-1 text-[13px] leading-5 text-ink-700">{tacticDesc(i18n, value)}</p>
      <p className="text-[12px] leading-5 tabular-nums text-ink-500">{tacticStats(i18n, value)}</p>
    </div>
  )
}
