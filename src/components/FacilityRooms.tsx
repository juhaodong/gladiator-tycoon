// 设施对话框里的「屋里」：不光能升级，还能直接看、直接安排在里面的人。
//   训练机构：左边挑人，右边就是档案页同一套训练栏（选属性 / 武器、看价钱和名额、开练）
//   医疗房：谁躺在床上、还要几天、去看档案
// 12-08 Nova：「这里不能直接放人进去练习」。

import { useState } from 'react'

import { DAILY_SETTLEMENT } from '../data/progression'
import { injuryDaysFor, type TrainingTarget } from '../domain/progression'
import { useI18n } from '../hooks/useI18n'
import type { Fighter } from '../models/Fighter'
import type { Save } from '../models/Save'
import { FighterAvatar } from './FighterAvatar'
import { TrainingPanel } from './TrainingPanel'
import { InjuryBadge } from './ui/Injury'

/** 名单里一个人：头像 + 名字 + 一行状态 */
function Row({
  f,
  note,
  warn,
  active,
  onClick,
}: {
  f: Fighter
  note?: string
  warn?: boolean
  active?: boolean
  onClick?: () => void
}) {
  const i18n = useI18n()
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-3 px-2 py-1.5 text-left transition ${
        active
          ? 'bg-cobalt-500/30 shadow-[inset_3px_0_0_var(--color-gold-400)]'
          : 'hover:bg-cobalt-500/15'
      }`}
    >
      <FighterAvatar fighter={f} size={40} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold text-white">
          {i18n.givenName(f.name)}
        </span>
        {note && (
          <span className={`block text-[13px] ${warn ? 'text-verm-300' : 'text-ink-500'}`}>
            {note}
          </span>
        )}
      </span>
    </button>
  )
}

export function TrainingRoom({
  save,
  fighters,
  onTrain,
}: {
  save: Save
  /** 在家的人（出征的不在） */
  fighters: readonly Fighter[]
  onTrain(fighterId: string, target: TrainingTarget): void
}) {
  const i18n = useI18n()
  const { t } = i18n
  const day = save.manager.dayIndex
  const ready = (f: Fighter) => f.status !== 'injured' && f.trainedDay !== day
  const [pick, setPick] = useState<string | null>(null)
  const chosen =
    fighters.find((f) => f.id === pick) ?? fighters.find(ready) ?? fighters[0] ?? undefined

  if (fighters.length === 0) {
    return <p className="text-sm text-ink-500">{t('room.nobody')}</p>
  }
  return (
    <div className="grid grid-cols-[13rem_1fr] gap-4 max-md:grid-cols-1">
      <div>
        <div className="mb-1 text-[13px] font-bold text-gold-300">{t('room.pick')}</div>
        <div className="max-h-[300px] space-y-0.5 overflow-y-auto pr-1">
          {fighters.map((f) => (
            <Row
              key={f.id}
              f={f}
              active={f.id === chosen?.id}
              onClick={() => setPick(f.id)}
              warn={f.status === 'injured'}
              note={
                f.status === 'injured'
                  ? t('room.injured')
                  : f.trainedDay === day
                    ? t('room.trained')
                    : t('room.ready')
              }
            />
          ))}
        </div>
      </div>
      {chosen && (
        <div className="min-w-0">
          <div className="text-[15px] font-bold text-white">{i18n.givenName(chosen.name)}</div>
          <TrainingPanel
            save={save}
            fighter={chosen}
            onTrain={(target) => onTrain(chosen.id, target)}
          />
        </div>
      )}
    </div>
  )
}

export function InfirmaryRoom({ save, onOpen }: { save: Save; onOpen(f: Fighter): void }) {
  const { t } = useI18n()
  const patients = save.fighters.filter((f) => f.status === 'injured')
  return (
    <div>
      <div className="mb-1 text-[13px] font-bold text-gold-300">
        {t('room.beds', { n: patients.length })}
      </div>
      {patients.length === 0 ? (
        <p className="text-sm text-ink-500">{t('room.bedsEmpty')}</p>
      ) : (
        <div className="space-y-1">
          {patients.map((f) => (
            <div key={f.id} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <Row f={f} onClick={() => onOpen(f)} />
              </div>
              <InjuryBadge fighter={f} />
            </div>
          ))}
        </div>
      )}
      <p className="mt-2 text-[13px] text-ink-500">
        {t('injury.infirmary', {
          n: injuryDaysFor(save.facilities, DAILY_SETTLEMENT.INJURY_RECOVER_DAYS),
        })}
      </p>
    </div>
  )
}
