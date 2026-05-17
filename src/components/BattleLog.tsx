import { useEffect, useRef } from 'react'

import type { BattleEvent } from '../models/Battle'

interface Props {
  events: readonly BattleEvent[]
  nameById: Map<string, string>
}

export function BattleLog({ events, nameById }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight
  }, [events.length])

  return (
    <div
      ref={ref}
      className="h-[420px] w-full overflow-y-auto rounded-md border border-stone-700 bg-stone-950 p-3 font-mono text-xs"
    >
      {events.map((e, i) => (
        <LogLine key={i} event={e} nameById={nameById} />
      ))}
      {events.length === 0 && <span className="text-stone-500">战斗未开始……</span>}
    </div>
  )
}

function nameOf(id: string, nameById: Map<string, string>): string {
  return nameById.get(id) ?? id.slice(0, 6)
}

function LogLine({
  event,
  nameById,
}: {
  event: BattleEvent
  nameById: Map<string, string>
}) {
  const e = event
  switch (e.type) {
    case 'battle-begin':
      return (
        <div className="text-bronze-400">
          ⚔ 战斗开始 ({e.width}×{e.height})
        </div>
      )
    case 'round-begin':
      return <div className="mt-2 text-bronze-400">—— 第 {e.round} 回合 ——</div>
    case 'turn-begin':
      return (
        <div className="mt-1 text-stone-400">
          T{e.turn} · {e.side === 'blue' ? '蓝' : '红'}·{nameOf(e.fighterId, nameById)}
        </div>
      )
    case 'action-announce': {
      const tag =
        e.action.type === 'attack'
          ? '攻击'
          : e.action.type === 'move'
            ? '移动'
            : e.action.type === 'rest'
              ? '休息'
              : e.action.type === 'surrender'
                ? '投降'
                : e.action.type === 'switch_weapon'
                  ? '换武器'
                  : e.action.type === 'getup'
                    ? '起身'
                    : '稳身'
      return (
        <div className="pl-3 text-stone-300">
          {tag}
          {e.action.type === 'move' && ` → (${e.action.to[0]},${e.action.to[1]})`}
          {e.action.type === 'attack' && ` → ${nameOf(e.action.targetId, nameById)}`}
          {e.reasoning && <span className="ml-2 italic text-stone-500">「{e.reasoning}」</span>}
        </div>
      )
    }
    case 'move':
      return null // action-announce 已展示
    case 'attack-attempt':
      return null // 太啰嗦，靠 damage/miss/dodge 体现
    case 'attack-miss':
      return (
        <div className="pl-6 text-stone-400">
          挥空：{nameOf(e.attackerId, nameById)} 未能命中 {nameOf(e.targetId, nameById)}
        </div>
      )
    case 'attack-blocked-los':
      return (
        <div className="pl-6 text-stone-500">视线被阻挡，攻击未能落下。</div>
      )
    case 'dodge':
      return (
        <div className="pl-6 text-indigo-300">
          {nameOf(e.targetId, nameById)} 闪过！
        </div>
      )
    case 'block':
      return (
        <div className="pl-6 text-stone-300">
          盾挡下了攻击（盾剩 {e.shieldHp} / 伤害 {Math.round(e.damage)}）
        </div>
      )
    case 'damage':
      return (
        <div className="pl-6">
          <span className="text-blood-600">-{Math.round(e.amount)} HP</span>{' '}
          <span className="text-stone-400">
            → {nameOf(e.targetId, nameById)} 剩 {Math.max(0, Math.round(e.remainingHp))} HP
          </span>
        </div>
      )
    case 'skill-trigger':
      return (
        <div className="pl-6 text-bronze-400">
          ✦ [{e.skillName}] {e.text}
        </div>
      )
    case 'state-change':
      return (
        <div className="pl-6 text-stone-500">
          {nameOf(e.fighterId, nameById)} 进入 {e.change} 状态
        </div>
      )
    case 'rest':
      return (
        <div className="pl-6 text-stone-400">
          {nameOf(e.fighterId, nameById)} 调匀气息，回 {e.gained} 体力
        </div>
      )
    case 'weapon-switch':
      return (
        <div className="pl-6 text-stone-300">
          {nameOf(e.fighterId, nameById)} 换用 {e.toWeapon}
        </div>
      )
    case 'death':
      return (
        <div className="pl-3 text-blood-600">
          ☠ {nameOf(e.fighterId, nameById)} 倒下了
        </div>
      )
    case 'surrender':
      return (
        <div className="pl-3 text-stone-400">
          🏳 {nameOf(e.fighterId, nameById)} 高举双手，投降
        </div>
      )
    case 'battle-end':
      return (
        <div className="mt-2 text-bronze-400">
          ⚔ 战斗结束 ——{' '}
          {e.winner === 'draw' ? '和局' : e.winner === 'blue' ? '蓝方胜' : '红方胜'}
          {e.mvpId && (
            <span className="ml-2 text-bronze-400">MVP: {nameOf(e.mvpId, nameById)}</span>
          )}
        </div>
      )
  }
}
