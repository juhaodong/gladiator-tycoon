import { useEffect, useRef } from 'react'

import { useI18n, type I18n } from '../hooks/useI18n'
import type { BattleEvent } from '../models/Battle'

interface Props {
  events: readonly BattleEvent[]
  nameById: Map<string, string>
  /** bare = 仅内容，无外层边框/底色（用于嵌入合并面板） */
  bare?: boolean
  heightClass?: string
}

export function BattleLog({ events, nameById, bare = false, heightClass }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const i18n = useI18n()
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight
  }, [events.length])

  const height = heightClass ?? 'h-[460px]'
  const chrome = bare ? '' : 'rounded-md border border-stone-700 bg-stone-950'

  return (
    <div
      ref={ref}
      className={`${height} w-full overflow-y-auto p-3 font-mono text-xs leading-relaxed ${chrome}`}
    >
      {events.map((e, i) => (
        <LogLine key={i} event={e} nameById={nameById} i18n={i18n} />
      ))}
      {events.length === 0 && <span className="text-stone-500">{i18n.t('log.notStarted')}</span>}
    </div>
  )
}

function nameOf(id: string, nameById: Map<string, string>): string {
  return nameById.get(id) ?? id.slice(0, 6)
}

function ActionLabel({ kind }: { kind: string }) {
  return (
    <span className="mr-1 inline-block min-w-[3.5em] rounded-sm bg-stone-800 px-1 text-[10px] tracking-wider text-stone-400">
      {kind}
    </span>
  )
}

function LogLine({
  event,
  nameById,
  i18n,
}: {
  event: BattleEvent
  nameById: Map<string, string>
  i18n: I18n
}) {
  const e = event
  const { t } = i18n
  const name = (id: string) => nameOf(id, nameById)
  switch (e.type) {
    case 'battle-begin':
      return (
        <div className="my-1 text-bronze-400">
          {t('log.battleBegin', { w: e.width, h: e.height })}
        </div>
      )
    case 'round-begin':
      return (
        <div className="my-2 border-t border-bronze-600/30 pt-1 text-bronze-400">
          {t('log.roundBegin', { n: e.round })}
        </div>
      )
    case 'turn-begin':
      return (
        <div className="mt-1.5 text-stone-500">
          <span className={e.side === 'blue' ? 'text-blue-300' : 'text-blood-600'}>
            ◆ T{e.turn}
          </span>
          {'  '}
          {e.side === 'blue' ? t('common.blueShort') : t('common.redShort')}·{name(e.fighterId)}
        </div>
      )
    case 'action-announce': {
      const tag = t(`action.${e.action.type}`)
      return (
        <div className="pl-3 text-stone-300">
          <ActionLabel kind={tag} />
          {e.action.type === 'move' && (
            <span className="text-stone-400">
              → ({e.action.to[0]},{e.action.to[1]})
            </span>
          )}
          {e.action.type === 'attack' && (
            <span className="text-stone-400">→ {name(e.action.targetId)}</span>
          )}
          {e.reasoning && (
            <span className="ml-2 italic text-bronze-400/90">
              「{i18n.reasoning(e.reasoning)}」
            </span>
          )}
        </div>
      )
    }
    case 'attack-attempt':
      return null
    case 'attack-out-of-range':
      return (
        <div className="pl-6 text-stone-500">
          {t('log.outOfRange', {
            name: name(e.attackerId),
            rear: e.weaponRear,
            far: e.weaponFar,
            dist: e.distance,
          })}
        </div>
      )
    case 'attack-roll': {
      const verdict = e.hit ? t('log.hit') : t('log.missed')
      return (
        <div className="pl-6 text-[10px] text-stone-500">
          {t('log.hitRoll', { hit: e.hitProb })} <span className="text-stone-600">vs</span>{' '}
          {t('log.dodgeVs')} {e.dodgeProb}{' '}
          <span className={e.hit ? 'text-bronze-400' : 'text-stone-400'}>{verdict}</span>
        </div>
      )
    }
    case 'damage-roll':
      return (
        <div className="pl-6 text-[10px] text-stone-500">
          {t('log.damageRoll', { base: e.baseAttack, rand: e.randomPart, weapon: e.weaponPart })}
          {e.buffMult !== 1 && <span className="text-bronze-400"> · buff×{e.buffMult}</span>}
          {' = '}
          <span className="text-blood-600">{e.total}</span>
        </div>
      )
    case 'attack-miss':
      return (
        <div className="pl-6 text-stone-400">
          <span className="font-semibold">{t('log.miss')}</span>{' '}
          {t('log.missDetail', { a: name(e.attackerId), d: name(e.targetId) })}
        </div>
      )
    case 'attack-blocked-los':
      return <div className="pl-6 text-stone-500">{t('log.losBlocked')}</div>
    case 'dodge':
      return (
        <div className="pl-6 text-indigo-300">
          <span className="font-semibold">{t('log.dodge')}</span>{' '}
          {t('log.dodgeDetail', { d: name(e.targetId) })}
          <span className="ml-2 text-[10px] text-stone-500">
            （roll {e.roll} &lt; chance {e.dodgeChance}）
          </span>
        </div>
      )
    case 'block':
      return (
        <div className="pl-6 text-bronze-400">
          <span className="font-semibold">{t('log.block')}</span>{' '}
          {t('log.blockDetail', {
            d: name(e.targetId),
            hp: e.shieldHp,
            dmg: Math.round(e.damage),
          })}
        </div>
      )
    case 'damage':
      return (
        <div className="pl-6">
          <span className="font-semibold text-blood-600">−{Math.round(e.amount)} HP</span>
          <span className="text-stone-400">
            {' → '}
            {t('log.remaining', {
              name: name(e.targetId),
              hp: Math.max(0, Math.round(e.remainingHp)),
            })}
          </span>
        </div>
      )
    case 'skill-trigger':
      return (
        <div className="my-0.5 pl-3 text-bronze-400">
          <span className="mr-1 inline-block rounded-sm bg-bronze-600 px-1 text-[10px] text-parchment-50">
            {t('log.skillTag')}
          </span>
          <span className="font-semibold">{i18n.skill(e.skillName)}</span>
          <span className="ml-2 italic text-bronze-400/80">— {i18n.skillText(e, name)}</span>
        </div>
      )
    case 'state-change':
      return (
        <div className="pl-6 text-[10px] text-stone-500">
          {t('log.state', {
            name: name(e.fighterId),
            state:
              e.change === 'stun'
                ? t('log.stateStun')
                : e.change === 'unstun'
                  ? t('log.stateUnstun')
                  : e.change === 'skip'
                    ? t('log.stateSkip')
                    : t('log.stateUnskip'),
          })}
        </div>
      )
    case 'rest':
      return (
        <div className="pl-6 text-stone-400">
          {t('log.rest', { name: name(e.fighterId), n: e.gained })}
        </div>
      )
    case 'weapon-switch':
      return (
        <div className="pl-6 text-stone-300">
          <span className="mr-1 text-[10px] text-stone-500">{t('log.switchTag')}</span>
          {t('log.switch', { name: name(e.fighterId), weapon: i18n.weapon(e.toWeapon) })}
        </div>
      )
    case 'death':
      return (
        <div className="my-1 pl-3 font-semibold text-blood-600">
          {t('log.death', { name: name(e.fighterId) })}
        </div>
      )
    case 'surrender':
      return (
        <div className="my-1 pl-3 text-stone-400">
          {t('log.surrender', { name: name(e.fighterId) })}
        </div>
      )
    case 'battle-end':
      return (
        <div className="mt-2 border-t border-bronze-600/30 pt-1 text-bronze-400">
          {t('log.battleEnd', {
            result:
              e.winner === 'draw'
                ? t('log.draw')
                : e.winner === 'blue'
                  ? t('log.blueWins')
                  : t('log.redWins'),
          })}
          {e.mvpId && <span className="ml-2 text-bronze-400">MVP {name(e.mvpId)}</span>}
        </div>
      )
  }
}
