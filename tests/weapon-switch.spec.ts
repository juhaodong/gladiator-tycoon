// 换武器回归：规则型 AI 不许在两把武器之间来回倒手、整场不出招（12-08 正式站「蓝色不还手」）。

import { describe, expect, it } from 'vitest'

import { runBattle } from '../src/domain/combat'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'

describe('规则型 AI 换武器', () => {
  it('不会连着三个回合都在换武器', async () => {
    let worst = 0
    for (let seed = 1; seed <= 60; seed++) {
      const rng = new Rng(seed * 7)
      const out = await runBattle({
        blueRoster: [generateFighter(rng, { id: `b${seed}` })],
        redRoster: [generateFighter(rng, { id: `r${seed}` })],
        seed,
      })
      // 每个人自己连着换了几次（中间出过招 / 走过位就清零）
      const run = new Map<string, number>()
      for (const e of out.events) {
        if (e.type === 'weapon-switch') {
          const n = (run.get(e.fighterId) ?? 0) + 1
          run.set(e.fighterId, n)
          worst = Math.max(worst, n)
        } else if (e.type === 'attack-roll') run.set(e.attackerId, 0)
      }
    }
    expect(worst).toBeLessThan(3)
  })
})
