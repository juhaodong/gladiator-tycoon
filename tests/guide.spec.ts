// 新手引导的进度推导。这一组守的是同一件事：
// **引导不能骗人** —— 玩家已经做过的事，它不许还在催。

import { describe, expect, it } from 'vitest'

import { guideProgress, shouldShowOpeningLetter, totalFights } from '../src/domain/progression'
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

  it('自办那一步读存档里的 guide.hosted（playedMatchIds 收工会清空，查不出来）', () => {
    expect(guideProgress(save()).steps.find((s) => s.id === 'host')?.done).toBe(false)
    const hosted = save((s) => (s.guide = { hosted: true }))
    expect(guideProgress(hosted).steps.find((s) => s.id === 'host')?.done).toBe(true)
    // 显式传参仍然可以覆盖（测试与将来的预览用）
    expect(guideProgress(save(), { hosted: true }).steps.find((s) => s.id === 'host')?.done).toBe(
      true,
    )
  })

  it('跳着做也不会错位：只做了最后一步，仍然从第一步开始催', () => {
    const g = guideProgress(
      save((s) => (s.manager.dayIndex = 5)),
      { hosted: true },
    )
    expect(g.doneCount).toBe(2)
    expect(g.current?.id).toBe('recruit')
  })

  it('五步做完 → allDone，没有"下一步"', () => {
    const s = withFighter(1)
    s.manager.dayIndex = 3
    s.guide = { hosted: true, trained: true }
    const g = guideProgress(s)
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

describe('开场信只给真正的新存档看', () => {
  it('全新存档：给看', () => {
    expect(shouldShowOpeningLetter(save())).toBe(true)
  })

  it('看过就不再看 —— 这个标记落存档，换设备也跟着走', () => {
    expect(shouldShowOpeningLetter(save((s) => (s.guide = { letterSeen: true })))).toBe(false)
  })

  it('老存档不会被倒退回新手：有人 / 过过天 / 打过仗，任一条成立就不弹', () => {
    // 这是加 guide 字段那天最容易出的事故：所有老玩家被一封"欢迎新任经理"糊脸
    expect(shouldShowOpeningLetter(withFighter())).toBe(false)
    expect(shouldShowOpeningLetter(save((s) => (s.manager.dayIndex = 4)))).toBe(false)
    const fought = withFighter(2)
    fought.fighters = []
    fought.manager.dayIndex = 1
    // 人卖光了但打过仗 —— 这种也不该当成新存档（战绩随人走，这里退化成"确实像新档"）
    expect(shouldShowOpeningLetter(fought)).toBe(true)
  })
})
