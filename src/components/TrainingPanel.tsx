// 斗士档案里的「训练」一栏：六项属性 + 主武器熟练，每行写着现值 → 练后、价钱、能不能练。
// 条件全由 domain/progression/training.ts 的 quoteTraining 判断，这里只负责摆出来。

import { FACILITIES } from '../data/facilities'
import { PROPERTY_NAMES } from '../data/properties'
import { TRAINING, sessionsFor } from '../data/training'
import {
  levelOf,
  quoteTraining,
  trainingSlotsLeft,
  type TrainingTarget,
} from '../domain/progression'
import { useI18n } from '../hooks/useI18n'
import { ludusIssue } from '../i18n/glossary/ludus'
import type { Fighter } from '../models/Fighter'
import type { Save } from '../models/Save'

interface Props {
  save: Save
  fighter: Fighter
  onTrain(target: TrainingTarget): void
}

export function TrainingPanel({ save, fighter, onTrain }: Props) {
  const i18n = useI18n()
  const { t, locale } = i18n
  const level = levelOf(save.facilities, 'training')
  const targets: TrainingTarget[] = [...PROPERTY_NAMES.map((_, i) => i), 'weapon']

  if (level === 0) {
    return (
      <p className="mt-2 text-xs leading-5 text-ink-500">
        {t('training.noHall', { cost: FACILITIES.training.tiers[0].cost })}
      </p>
    )
  }

  const busy = fighter.trainedDay === save.manager.dayIndex
  return (
    <div className="mt-2">
      <div className="flex items-baseline justify-between text-[11px] text-ink-500">
        <span className="num text-gold-300">
          {t('training.slots', { left: trainingSlotsLeft(save), total: sessionsFor(level) })}
        </span>
        {busy && <span className="text-cobalt-300">{t('training.trainedToday')}</span>}
      </div>
      <ul className="mt-2 space-y-1">
        {targets.map((target) => {
          const q = quoteTraining(save, fighter, target)
          const label =
            target === 'weapon'
              ? t('training.weapon', { name: i18n.proficiency(fighter.preferredWeapon) })
              : i18n.property(target)
          const capped = q.blocks.includes('capped')
          // 只把「这一行特有的」原因写出来；名额、没建这类全局原因在上面已经说了
          const why = q.blocks.find((b) => b === 'gold' || b === 'notHealthy')
          return (
            <li
              key={String(target)}
              className="grid grid-cols-[1fr_auto_auto] items-center gap-3 border-b border-cobalt-500/10 py-1"
            >
              <span
                className="min-w-0 truncate text-sm text-ink-700"
                title={why ? ludusIssue(locale, { code: `training.${why}` }) : undefined}
              >
                {label}
                <span className="ml-2 text-[10px] text-ink-500">
                  {t('training.cap', { n: q.cap })}
                </span>
              </span>
              <span className="num text-right text-sm tabular-nums text-white">
                {q.before}
                {!capped && <span className="text-gold-300"> → {q.after}</span>}
              </span>
              <button
                disabled={!q.ok}
                onClick={() => onTrain(target)}
                className="cut min-w-[5.5rem] bg-night-950/60 px-3 py-1 text-xs font-bold text-parchment-100 shadow-[inset_0_0_0_1px_rgba(245,184,46,.45)] transition [--cut:6px] enabled:hover:bg-gold-400/15 disabled:opacity-35"
              >
                {capped ? t('training.capped') : `${t('training.btn')} · ${q.cost} g`}
              </button>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-[11px] leading-4 text-ink-500">
        {t('training.hint', { attr: TRAINING.attrGain, prof: TRAINING.profGain })}
      </p>
    </div>
  )
}
