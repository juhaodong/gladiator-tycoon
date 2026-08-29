// 新手引导的进度推导。这一组守的是同一件事：
// **引导不能骗人** —— 玩家已经做过的事，它不许还在催。

import { describe, expect, it } from 'vitest'

import { guideProgress, totalFights } from '../src/domain/progression'
import { generateFighter } from '../src/domain/fighter/generate'
import { Rng } from '../src/domain/rng'
import { emptySave } from '../src/services/SaveService'
import type { Save } from '../src/models/Save'

function save(patch: (s: Save) => void = () => {}): Save {
  const s = emptySave('owner', '测试经理')
  patch(s)
  return s
}

const withFighter = (fights = 0) =>
  save((s) => {
    const f = generateFighter(new Rng(3))
    s.fighters = [{ ...f, record: { fights, wins: 0, goldEarned: 0 } }]
  })

describe('引导进度', () => {
  it('全新存档：第一步是招人，一条都没打勾', () => {
    const g = guideProgress(save())
    expect(g.doneCount).toBe(0)
    expect(g.current?.id).toBe('recruit')
    expect(g.allDone).toBe(false)
  })

  it('招到人之后不再催招人，改催出战', () => {
    const g = guideProgress(withFighter())
    expect(g.steps.find((s) => s.id === 'recruit')?.done).toBe(true)
    expect(g.current?.id).toBe('fight')
  })

  it('打过仗就认，哪怕人后来死光了 —— 战绩记在活着的人身上', () => {
    expect(guideProgress(withFighter(2)).steps.find((s) => s.id === 'fight')?.done).toBe(true)
    // 人全没了：这一步会退回未完成，但引导不会因此报错或卡住
    const wiped = guideProgress(save((s) => (s.fighters = [])))
    expect(wiped.current?.id).toBe('recruit')
  })

  it('收工过一天就打勾', () => {
    const g = guideProgress(save((s) => (s.manager.dayIndex = 2)))
    expect(g.steps.find((s) => s.id === 'endday')?.done).toBe(true)
  })

  it('自办那一步由外部标记决定（playedMatchIds 收工会清空，查不出来）', () => {
    expect(guideProgress(save()).steps.find((s) => s.id === 'host')?.done).toBe(false)
    expect(
      guideProgress(save(), { hosted: true }).steps.find((s) => s.id === 'host')?.done,
    ).toBe(true)
  })

  it('跳着做也不会错位：只做了最后一步，仍然从第一步开始催', () => {
    const g = guideProgress(save((s) => (s.manager.dayIndex = 5)), { hosted: true })
    expect(g.doneCount).toBe(2)
    expect(g.current?.id).toBe('recruit')
  })

  it('四步做完 → allDone，没有"下一步"', () => {
    const s = withFighter(1)
    s.manager.dayIndex = 3
    const g = guideProgress(s, { hosted: true })
    expect(g.allDone).toBe(true)
    expect(g.current).toBeUndefined()
  })

  it('totalFights 把每个人的场次加起来', () => {
    const rng = new Rng(9)
    const s = save((x) => {
      x.fighters = [
        { ...generateFighter(rng), record: { fights: 2, wins: 1, goldEarned: 10 } },
        { ...generateFighter(rng), record: { fights: 3, wins: 0, goldEarned: 0 } },
      ]
    })
    expect(totalFights(s)).toBe(5)
  })
})
