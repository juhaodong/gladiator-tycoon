// 验尸：从事件流里还原「谁死了、死在谁手上、死于哪一招」。
//
// docs/06-progression.md §4.3 要求死亡时给玩家一封信，信里要写清楚
// 「在哪一场、被谁、什么招式」。引擎的 `death` 事件只带一个 id，
// 剩下的得从它前面的 damage / skill-trigger 里倒推出来。
//
// 致命一击的那句描写直接复用 narrateBattle 的产出 —— 讣告里读到的句子，
// 和玩家刚才在战斗日志里读到的是同一句，不另起炉灶。

import type { BattleEvent } from '../../models/Battle'

import { narrateBattle, type NarrationActor, type NarrationBook } from './narrate'

export interface FallenSummary {
  fighterId: string
  /** 补刀的人；没找到（如坠亡/超时）时为空 */
  killerId?: string
  killerName?: string
  /** 致命一击用的兵器名 */
  weapon?: string
  /** 致命一击当时触发的技能名 */
  skillName?: string
  /** 致命一击那一句战斗纪事 */
  fatalLine?: string
}

/**
 * 找出每个阵亡者的死因。
 *
 * 判定方式：`death` 事件往前找最近一条打在他身上的 `damage` —— 那就是致命一击。
 * 顺带记下当时攻击者手里的兵器，以及紧邻的 `skill-trigger`（如果这一下是技能打出来的）。
 */
export function summarizeFallen(
  events: readonly BattleEvent[],
  actors: ReadonlyMap<string, NarrationActor>,
  /** 纪事词典；缺省为中文。非中文界面用它把致命一击讲成本地语言 */
  book?: NarrationBook,
): FallenSummary[] {
  const lines = narrateBattle(events, actors, book)
  // 事件下标 → 那一行散文（damage 事件产出的第一行就是命中描写）
  const proseByIndex = new Map<number, string>()
  for (const l of lines) {
    if (l.kind === 'prose' && !proseByIndex.has(l.index)) proseByIndex.set(l.index, l.text)
  }

  const out: FallenSummary[] = []

  events.forEach((e, deathIndex) => {
    if (e.type !== 'death') return
    const deadId = e.fighterId
    const summary: FallenSummary = { fighterId: deadId }

    // 往回找最近一次打在他身上的伤害
    let weaponInHand: string | undefined
    for (let i = deathIndex - 1; i >= 0; i--) {
      const prev = events[i]
      if (prev.type !== 'damage' || prev.targetId !== deadId) continue

      summary.killerId = prev.attackerId
      summary.killerName = actors.get(prev.attackerId)?.name
      summary.fatalLine = proseByIndex.get(i)

      // 再往回找这个攻击者最后一次亮出的兵器
      for (let j = i - 1; j >= 0; j--) {
        const w = events[j]
        if (w.type === 'attack-attempt' && w.attackerId === prev.attackerId) {
          weaponInHand = w.weapon
          break
        }
        if (w.type === 'weapon-switch' && w.fighterId === prev.attackerId) {
          weaponInHand = w.toWeapon
          break
        }
      }
      summary.weapon = weaponInHand

      // 致命一击前后紧邻的技能触发（容忍 3 条事件的间隔）
      for (let k = Math.max(0, i - 3); k < i; k++) {
        const s = events[k]
        if (s.type === 'skill-trigger' && s.fighterId === prev.attackerId) {
          summary.skillName = s.skillName
        }
      }
      break
    }

    out.push(summary)
  })

  return out
}
