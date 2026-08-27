// 战斗纪事回归。最要紧的一条：**确定性** —— 回放必须字字相同。
// 文案调子见 docs/00-overview.md §风格基调。

import { describe, expect, it } from 'vitest'

import { narrateBattle, type NarrationActor } from '../src/domain/combat/narrate'
import type { BattleEvent } from '../src/models/Battle'

const ACTORS = new Map<string, NarrationActor>([
  ['a', { name: 'Borys·Oswald', side: 'blue', maxHp: 400 }],
  ['b', { name: 'Tiberius·Marsh', side: 'red', maxHp: 400 }],
])

function attackSeq(amount: number, weapon = '双手剑'): BattleEvent[] {
  return [
    { type: 'attack-attempt', attackerId: 'a', targetId: 'b', weapon },
    {
      type: 'attack-roll',
      attackerId: 'a',
      targetId: 'b',
      hitProb: 0.6,
      dodgeProb: 0.1,
      hit: true,
    },
    {
      type: 'damage',
      attackerId: 'a',
      targetId: 'b',
      amount,
      remainingHp: 400 - amount,
    },
  ]
}

describe('战斗纪事', () => {
  it('同一批事件两次叙述完全一致', () => {
    const events = [
      { type: 'battle-begin', width: 20, height: 14, bluePositions: [], redPositions: [] },
      ...attackSeq(60),
      ...attackSeq(12, '弓箭'),
      { type: 'death', fighterId: 'b' },
    ] as BattleEvent[]

    const a = narrateBattle(events, ACTORS)
    const b = narrateBattle(events, ACTORS)
    expect(a.map((l) => l.text)).toEqual(b.map((l) => l.text))
  })

  it('伤害行是散文，不是「-N HP」', () => {
    const [prose] = narrateBattle(attackSeq(60), ACTORS).filter((l) => l.kind === 'prose')
    expect(prose.text).toContain('Borys·Oswald')
    expect(prose.text).not.toMatch(/HP/)
    expect(prose.text).not.toMatch(/\d+ ?点/)
    // 句子里应该有兵器动作 + 中招部位 + 伤势
    expect(prose.text.length).toBeGreaterThan(10)
  })

  it('数值明细单独归到 stat 行，可被过滤掉', () => {
    const lines = narrateBattle(attackSeq(60), ACTORS)
    const stats = lines.filter((l) => l.kind === 'stat')
    expect(stats.length).toBeGreaterThan(0)
    expect(stats.some((l) => l.text.includes('HP'))).toBe(true)
    // 过滤掉 stat 之后不该剩下任何裸数字明细
    const prose = lines.filter((l) => l.kind !== 'stat')
    expect(prose.every((l) => !l.text.includes('命中 0.'))).toBe(true)
  })

  it('轻伤与重伤读起来不一样', () => {
    const graze = narrateBattle(attackSeq(8), ACTORS).find((l) => l.kind === 'prose')
    const savage = narrateBattle(attackSeq(150), ACTORS).find((l) => l.kind === 'prose')
    expect(graze?.tone).toBe('muted')
    expect(savage?.tone).toBe('blood')
  })

  it('不同兵器给出不同的动作描写', () => {
    const bow = narrateBattle(attackSeq(60, '弓箭'), ACTORS).find((l) => l.kind === 'prose')
    const sword = narrateBattle(attackSeq(60, '双手剑'), ACTORS).find((l) => l.kind === 'prose')
    expect(bow!.text).not.toBe(sword!.text)
    expect(bow!.text).toMatch(/箭|弓|矢/)
  })

  it('掉进濒死线时补一句，之后不再重复', () => {
    // maxHp 400，濒死线 10% = 40
    const crossing: BattleEvent[] = [
      { type: 'attack-attempt', attackerId: 'a', targetId: 'b', weapon: '短剑' },
      { type: 'damage', attackerId: 'a', targetId: 'b', amount: 370, remainingHp: 30 },
    ]
    const after: BattleEvent[] = [
      { type: 'attack-attempt', attackerId: 'a', targetId: 'b', weapon: '短剑' },
      { type: 'damage', attackerId: 'a', targetId: 'b', amount: 10, remainingHp: 20 },
    ]
    const crossed = narrateBattle(crossing, ACTORS).filter((l) => l.kind === 'prose')
    const already = narrateBattle(after, ACTORS).filter((l) => l.kind === 'prose')
    expect(crossed).toHaveLength(2) // 命中一句 + 濒死一句
    expect(already).toHaveLength(1) // 已经在线下了，不再提醒
  })

  it('LLM 的推理原样带到 intent 行上', () => {
    const events: BattleEvent[] = [
      {
        type: 'action-announce',
        fighterId: 'a',
        action: { type: 'attack', targetId: 'b' },
        reasoning: '他右肩下沉了，那边是空的。',
      },
    ]
    const [line] = narrateBattle(events, ACTORS)
    expect(line.kind).toBe('intent')
    expect(line.reasoning).toBe('他右肩下沉了，那边是空的。')
  })

  it('未知 id 不会炸，退化成短 id', () => {
    const events: BattleEvent[] = [{ type: 'death', fighterId: 'ghost-9999' }]
    expect(() => narrateBattle(events, ACTORS)).not.toThrow()
    expect(narrateBattle(events, ACTORS)[0].text).toContain('ghost-')
  })
})
