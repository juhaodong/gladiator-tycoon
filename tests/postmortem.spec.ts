// 验尸回归。讣告的每一栏都靠它，写错了玩家会看到「殁于 undefined」。

import { describe, expect, it } from 'vitest'

import type { NarrationActor } from '../src/domain/combat/narrate'
import { summarizeFallen } from '../src/domain/combat/postmortem'
import type { BattleEvent } from '../src/models/Battle'

const ACTORS = new Map<string, NarrationActor>([
  ['a', { name: 'Borys', side: 'blue', maxHp: 400 }],
  ['b', { name: 'Tiberius', side: 'red', maxHp: 400 }],
  ['c', { name: 'Akil', side: 'red', maxHp: 400 }],
])

describe('验尸', () => {
  it('认出补刀的人、兵器与致命一击的描写', () => {
    const events: BattleEvent[] = [
      { type: 'attack-attempt', attackerId: 'b', targetId: 'a', weapon: '长枪' },
      { type: 'damage', attackerId: 'b', targetId: 'a', amount: 380, remainingHp: 20 },
      { type: 'attack-attempt', attackerId: 'b', targetId: 'a', weapon: '长枪' },
      { type: 'damage', attackerId: 'b', targetId: 'a', amount: 20, remainingHp: 0 },
      { type: 'death', fighterId: 'a' },
    ]
    const [dead] = summarizeFallen(events, ACTORS)
    expect(dead.fighterId).toBe('a')
    expect(dead.killerName).toBe('Tiberius')
    expect(dead.weapon).toBe('长枪')
    expect(dead.fatalLine).toBeTruthy()
    expect(dead.fatalLine).toContain('Tiberius')
  })

  it('找的是最后一击，不是第一击', () => {
    const events: BattleEvent[] = [
      { type: 'attack-attempt', attackerId: 'b', targetId: 'a', weapon: '弓箭' },
      { type: 'damage', attackerId: 'b', targetId: 'a', amount: 200, remainingHp: 200 },
      { type: 'attack-attempt', attackerId: 'c', targetId: 'a', weapon: '双手剑' },
      { type: 'damage', attackerId: 'c', targetId: 'a', amount: 200, remainingHp: 0 },
      { type: 'death', fighterId: 'a' },
    ]
    const [dead] = summarizeFallen(events, ACTORS)
    expect(dead.killerName).toBe('Akil')
    expect(dead.weapon).toBe('双手剑')
  })

  it('打在别人身上的伤害不算数', () => {
    const events: BattleEvent[] = [
      { type: 'attack-attempt', attackerId: 'a', targetId: 'c', weapon: '短剑' },
      { type: 'damage', attackerId: 'a', targetId: 'c', amount: 50, remainingHp: 350 },
      { type: 'attack-attempt', attackerId: 'b', targetId: 'a', weapon: '投枪' },
      { type: 'damage', attackerId: 'b', targetId: 'a', amount: 400, remainingHp: 0 },
      { type: 'death', fighterId: 'a' },
    ]
    const [dead] = summarizeFallen(events, ACTORS)
    expect(dead.killerName).toBe('Tiberius')
    expect(dead.weapon).toBe('投枪')
  })

  it('带上致命一击附近触发的技能', () => {
    const events: BattleEvent[] = [
      { type: 'attack-attempt', attackerId: 'b', targetId: 'a', weapon: '双手剑' },
      { type: 'skill-trigger', fighterId: 'b', skillName: '力竭一击', text: '倾尽全力' },
      { type: 'damage', attackerId: 'b', targetId: 'a', amount: 400, remainingHp: 0 },
      { type: 'death', fighterId: 'a' },
    ]
    const [dead] = summarizeFallen(events, ACTORS)
    expect(dead.skillName).toBe('力竭一击')
  })

  it('换过兵器之后认新兵器', () => {
    const events: BattleEvent[] = [
      { type: 'weapon-switch', fighterId: 'b', toWeapon: '短剑' },
      { type: 'damage', attackerId: 'b', targetId: 'a', amount: 400, remainingHp: 0 },
      { type: 'death', fighterId: 'a' },
    ]
    const [dead] = summarizeFallen(events, ACTORS)
    expect(dead.weapon).toBe('短剑')
  })

  it('找不到死因也不炸 —— 字段留空，UI 有兜底文案', () => {
    const events: BattleEvent[] = [{ type: 'death', fighterId: 'a' }]
    const [dead] = summarizeFallen(events, ACTORS)
    expect(dead.fighterId).toBe('a')
    expect(dead.killerName).toBeUndefined()
    expect(dead.fatalLine).toBeUndefined()
  })

  it('一场死好几个都能各自认领死因', () => {
    const events: BattleEvent[] = [
      { type: 'attack-attempt', attackerId: 'b', targetId: 'a', weapon: '长枪' },
      { type: 'damage', attackerId: 'b', targetId: 'a', amount: 400, remainingHp: 0 },
      { type: 'death', fighterId: 'a' },
      { type: 'attack-attempt', attackerId: 'a', targetId: 'c', weapon: '弓箭' },
      { type: 'damage', attackerId: 'a', targetId: 'c', amount: 400, remainingHp: 0 },
      { type: 'death', fighterId: 'c' },
    ]
    const all = summarizeFallen(events, ACTORS)
    expect(all).toHaveLength(2)
    expect(all[0].killerName).toBe('Tiberius')
    expect(all[1].killerName).toBe('Borys')
    expect(all[1].weapon).toBe('弓箭')
  })
})
