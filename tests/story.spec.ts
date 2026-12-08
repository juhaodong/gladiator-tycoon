// 剧情与老教头的提示：该演哪段从存档推导。守的是：
//   - 新档读完开场信接序章；老存档不会被一口气灌下整季对白
//   - 每段只演一次，奖励只发一次
//   - 结局只演一个
//   - 每段的每一句在三种语言里都有台词

import { describe, expect, it } from 'vitest'

import { STORY_BEATS } from '../src/data/story'
import { generateFighter } from '../src/domain/fighter/generate'
import { markSeen, pendingBeat } from '../src/domain/progression'
import { Rng } from '../src/domain/rng'
import { MESSAGES, LOCALES } from '../src/i18n'
import type { Save } from '../src/models/Save'
import { emptySave } from '../src/services/SaveService'

function fresh(patch: (s: Save) => void = () => {}): Save {
  const s = emptySave('owner', '测试')
  patch(s)
  return s
}

/** 把当前该演的全部演完，返回演过的顺序 */
function playAll(s: Save): { ids: string[]; save: Save } {
  const ids: string[] = []
  let cur = s
  for (let b = pendingBeat(cur); b; b = pendingBeat(cur)) {
    ids.push(b.id)
    cur = markSeen(cur, b.id)
    if (ids.length > 50) throw new Error('loop')
  }
  return { ids, save: cur }
}

describe('剧情触发', () => {
  it('开场信没读之前什么都不演；读完先演序章', () => {
    expect(pendingBeat(fresh())).toBeUndefined()
    const s = fresh((x) => (x.guide = { letterSeen: true }))
    expect(pendingBeat(s)?.id).toBe('prologue')
  })

  it('老存档（第 20 天、没有 story 字段）不补序章、不补周赛', () => {
    const s = fresh((x) => {
      x.manager.dayIndex = 20
      x.guide = { letterSeen: true }
      x.fighters = [generateFighter(new Rng(1))]
    })
    const { ids } = playAll(s)
    expect(ids).not.toContain('prologue')
    expect(ids).not.toContain('firstWeekly')
  })

  it('第一次赢、第一次死人、欠债各演一次', () => {
    const s = fresh((x) => {
      x.guide = { letterSeen: true }
      x.story = { firstWinDay: 1, fallen: 1 }
      x.debt = { amount: 100, since: 1, dueDay: 16 }
    })
    const { ids, save } = playAll(s)
    expect(ids).toEqual(expect.arrayContaining(['prologue', 'firstWin', 'firstDeath', 'debt']))
    expect(pendingBeat(save)).toBeUndefined()
  })

  it('终局赛赢了只演胜利结局，输的那个也算看过', () => {
    const s = fresh((x) => {
      x.manager.dayIndex = 30
      x.guide = { letterSeen: true }
      x.story = { finale: 'won', seen: ['prologue'] }
    })
    expect(pendingBeat(s)?.id).toBe('endingWon')
    const after = markSeen(s, 'endingWon')
    expect(after.story?.seen).toContain('endingLost')
  })

  it('社会地位到 3 级：请柬那段给一次影响力，重读不再给', () => {
    const s = fresh((x) => {
      x.manager.socialStatus = 3
      x.manager.dayIndex = 25
    })
    expect(pendingBeat(s)?.id).toBe('status3')
    const once = markSeen(s, 'status3')
    expect(once.manager.influence).toBeGreaterThan(s.manager.influence)
    expect(markSeen(once, 'status3').manager.influence).toBe(once.manager.influence)
  })

  it('建了训练机构，老教头讲一次训练', () => {
    const s = fresh((x) => {
      x.manager.dayIndex = 2
      x.facilities = { ...x.facilities, training: 1 }
      x.story = { seen: ['prologue'] }
    })
    expect(pendingBeat(s)?.id).toBe('tipTraining')
  })

  it('破产之后不演', () => {
    const s = fresh((x) => {
      x.guide = { letterSeen: true }
      x.bankruptAt = 5
    })
    expect(pendingBeat(s)).toBeUndefined()
  })
})

describe('台词齐全', () => {
  it('每段每一句三种语言都有、都不是空的', () => {
    for (const locale of LOCALES) {
      const beats = MESSAGES[locale].tale.beats as Record<string, Record<string, string>>
      for (const b of STORY_BEATS) {
        const lines = beats[b.id]
        expect(lines, `${locale} ${b.id}`).toBeTruthy()
        // 台词数必须和说话人数一样多 —— 多一句少一句都是对不上
        expect(Object.keys(lines).length, `${locale} ${b.id}`).toBe(b.speakers.length)
        b.speakers.forEach((_, i) => expect(lines[`l${i + 1}`]?.length).toBeGreaterThan(5))
      }
    }
  })
})
