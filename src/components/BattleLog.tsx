import { useEffect, useRef } from 'react'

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
        <LogLine key={i} event={e} nameById={nameById} />
      ))}
      {events.length === 0 && <span className="text-stone-500">战斗未开始……</span>}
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
}: {
  event: BattleEvent
  nameById: Map<string, string>
}) {
  const e = event
  switch (e.type) {
    case 'battle-begin':
      return (
        <div className="my-1 text-bronze-400">
          ▼ 战场展开 · {e.width}×{e.height}
        </div>
      )
    case 'round-begin':
      return (
        <div className="my-2 border-t border-bronze-600/30 pt-1 text-bronze-400">
          ── 第 {e.round} 回合 ──
        </div>
      )
    case 'turn-begin':
      return (
        <div className="mt-1.5 text-stone-500">
          <span className={e.side === 'blue' ? 'text-blue-300' : 'text-blood-600'}>
            ◆ T{e.turn}
          </span>
          {'  '}
          {e.side === 'blue' ? '蓝' : '红'}·{nameOf(e.fighterId, nameById)}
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
          <ActionLabel kind={tag} />
          {e.action.type === 'move' && (
            <span className="text-stone-400">
              → ({e.action.to[0]},{e.action.to[1]})
            </span>
          )}
          {e.action.type === 'attack' && (
            <span className="text-stone-400">→ {nameOf(e.action.targetId, nameById)}</span>
          )}
          {e.reasoning && (
            <span className="ml-2 italic text-bronze-400/90">「{e.reasoning}」</span>
          )}
        </div>
      )
    }
    case 'attack-attempt':
      return null
    case 'attack-out-of-range':
      return (
        <div className="pl-6 text-stone-500">
          够不着 — {nameOf(e.attackerId, nameById)} 的 武器射程 [{e.weaponRear}, {e.weaponFar}]，目标 {e.distance} 格外
        </div>
      )
    case 'attack-roll': {
      const verdict = e.hit ? '✓ 命中' : '✗ 失手'
      return (
        <div className="pl-6 text-[10px] text-stone-500">
          🎲 命中检定：{e.hitProb} <span className="text-stone-600">vs</span> 闪避{' '}
          {e.dodgeProb}{' '}
          <span className={e.hit ? 'text-bronze-400' : 'text-stone-400'}>{verdict}</span>
        </div>
      )
    }
    case 'damage-roll':
      return (
        <div className="pl-6 text-[10px] text-stone-500">
          🎲 伤害：基础 {e.baseAttack} + 浮动 {e.randomPart} + 武器 {e.weaponPart}
          {e.buffMult !== 1 && (
            <span className="text-bronze-400"> · buff×{e.buffMult}</span>
          )}
          {' = '}
          <span className="text-blood-600">{e.total}</span>
        </div>
      )
    case 'attack-miss':
      return (
        <div className="pl-6 text-stone-400">
          <span className="font-semibold">挥空。</span>{' '}
          {nameOf(e.attackerId, nameById)} 没能碰到 {nameOf(e.targetId, nameById)}
        </div>
      )
    case 'attack-blocked-los':
      return (
        <div className="pl-6 text-stone-500">视线被阻挡，箭矢失却目标。</div>
      )
    case 'dodge':
      return (
        <div className="pl-6 text-indigo-300">
          <span className="font-semibold">闪过！</span>{' '}
          {nameOf(e.targetId, nameById)} 侧身让开
          <span className="ml-2 text-[10px] text-stone-500">
            （roll {e.roll} &lt; chance {e.dodgeChance}）
          </span>
        </div>
      )
    case 'block':
      return (
        <div className="pl-6 text-bronze-400">
          <span className="font-semibold">盾挡！</span>{' '}
          {nameOf(e.targetId, nameById)} 的盾承下了一击（盾余 {e.shieldHp} ·
          吃伤 {Math.round(e.damage)}）
        </div>
      )
    case 'damage':
      return (
        <div className="pl-6">
          <span className="font-semibold text-blood-600">
            −{Math.round(e.amount)} HP
          </span>
          <span className="text-stone-400">
            {' → '}
            {nameOf(e.targetId, nameById)} 剩 {Math.max(0, Math.round(e.remainingHp))}{' '}
            HP
          </span>
        </div>
      )
    case 'skill-trigger':
      return (
        <div className="my-0.5 pl-3 text-bronze-400">
          <span className="mr-1 inline-block rounded-sm bg-bronze-600 px-1 text-[10px] text-parchment-50">
            技
          </span>
          <span className="font-semibold">{e.skillName}</span>
          <span className="ml-2 italic text-bronze-400/80">— {e.text}</span>
        </div>
      )
    case 'state-change':
      return (
        <div className="pl-6 text-[10px] text-stone-500">
          状态：{nameOf(e.fighterId, nameById)} →{' '}
          {e.change === 'stun'
            ? '击倒'
            : e.change === 'unstun'
              ? '起身'
              : e.change === 'skip'
                ? '失衡'
                : '稳身'}
        </div>
      )
    case 'rest':
      return (
        <div className="pl-6 text-stone-400">
          {nameOf(e.fighterId, nameById)} 调匀气息（+{e.gained} 体力）
        </div>
      )
    case 'weapon-switch':
      return (
        <div className="pl-6 text-stone-300">
          <span className="mr-1 text-[10px] text-stone-500">换刀</span>
          {nameOf(e.fighterId, nameById)} 拔出 {e.toWeapon}
        </div>
      )
    case 'death':
      return (
        <div className="my-1 pl-3 font-semibold text-blood-600">
          ☠ {nameOf(e.fighterId, nameById)} 倒在沙地上
        </div>
      )
    case 'surrender':
      return (
        <div className="my-1 pl-3 text-stone-400">
          🏳 {nameOf(e.fighterId, nameById)} 抛剑伏地
        </div>
      )
    case 'battle-end':
      return (
        <div className="mt-2 border-t border-bronze-600/30 pt-1 text-bronze-400">
          ▲ 战斗结束 ——{' '}
          {e.winner === 'draw' ? '和局' : e.winner === 'blue' ? '蓝方胜' : '红方胜'}
          {e.mvpId && (
            <span className="ml-2 text-bronze-400">MVP {nameOf(e.mvpId, nameById)}</span>
          )}
        </div>
      )
  }
}
