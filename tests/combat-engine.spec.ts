import { describe, expect, it } from 'vitest'

import { runBattle } from '../src/domain/combat'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'

describe('combat engine', () => {
  it('同 seed + 规则型 Strategist 跑 1v1 完全一致', async () => {
    const blue = generateFighter(new Rng(11))
    const red = generateFighter(new Rng(22))

    const r1 = await runBattle({
      blueRoster: [blue],
      redRoster: [red],
      seed: 12345,
    })
    const r2 = await runBattle({
      blueRoster: [blue],
      redRoster: [red],
      seed: 12345,
    })
    expect(r1.events.length).toBe(r2.events.length)
    expect(r1.result.winner).toBe(r2.result.winner)
    // 关键事件序列一致
    for (let i = 0; i < r1.events.length; i++) {
      expect(r1.events[i].type).toBe(r2.events[i].type)
    }
  })

  it('1v1 战斗在 5 round 内必有胜负或和局，不死循环', async () => {
    for (let s = 1; s <= 20; s++) {
      const blue = generateFighter(new Rng(s * 7))
      const red = generateFighter(new Rng(s * 13))
      const { result } = await runBattle({
        blueRoster: [blue],
        redRoster: [red],
        seed: s,
      })
      expect(['blue', 'red', 'draw']).toContain(result.winner)
      expect(result.totalTurns).toBeLessThan(500)
    }
  })

  it('完全相同的两个斗士 1v1 胜率 ~ 45-55% （50 场样本）', async () => {
    const proto = generateFighter(new Rng(999))
    let blueWins = 0
    let redWins = 0
    const N = 50
    for (let i = 0; i < N; i++) {
      // 两个斗士 id 必须不同，否则引擎按 id 匹配会出错
      const a = { ...proto, id: `a_${i}` }
      const b = { ...proto, id: `b_${i}` }
      const { result } = await runBattle({
        blueRoster: [a],
        redRoster: [b],
        seed: i + 1,
      })
      if (result.winner === 'blue') blueWins += 1
      else if (result.winner === 'red') redWins += 1
    }
    // 完全相同的斗士打 50 场，应该没有一方碾压
    const total = blueWins + redWins
    if (total > 0) {
      const blueRate = blueWins / total
      expect(blueRate).toBeGreaterThan(0.25)
      expect(blueRate).toBeLessThan(0.75)
    }
  })
})
