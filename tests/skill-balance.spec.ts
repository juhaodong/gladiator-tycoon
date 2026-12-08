// 技能强度的回归网。
//
// 做法：同一个斗士复制两份，一份带某个技能、一份什么技能都不带，镜像对打 N 场，
// 看带技能那一边的胜率。完全对等时是 50%；docs/03「强度审查」的表是 2000 场跑出来的。
//
// 这里只拦「明显超标」：12-08 之前嗜血渴望 97%、震慑 99%，
// 一个技能就把一场对局定死了。上限放宽到 72%，给抽样噪声留余地。

import { describe, expect, it } from 'vitest'

import { runBattle } from '../src/domain/combat'
import { COMMON_SKILLS } from '../src/data/skills'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'

const N = 200
const CEILING = 0.72

async function winRate(skill: string): Promise<number> {
  let score = 0
  for (let i = 0; i < N; i++) {
    const proto = generateFighter(new Rng(1000 + i))
    const skilled = { ...proto, id: `s_${i}`, skills: [skill] }
    const plain = { ...proto, id: `p_${i}`, skills: [] }
    const skilledBlue = i % 2 === 0
    const { result } = await runBattle({
      blueRoster: [skilledBlue ? skilled : plain],
      redRoster: [skilledBlue ? plain : skilled],
      seed: 50000 + i,
    })
    const mine = skilledBlue ? 'blue' : 'red'
    if (result.winner === mine) score += 1
    else if (result.winner === 'draw') score += 0.5
  }
  return score / N
}

describe('技能强度：单个技能不能把一对一镜像对局定死', () => {
  for (const s of COMMON_SKILLS) {
    it(`${s.name} 胜率 ≤ ${CEILING * 100}%`, async () => {
      expect(await winRate(s.name)).toBeLessThanOrEqual(CEILING)
    })
  }
})
