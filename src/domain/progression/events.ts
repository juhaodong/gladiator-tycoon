// 每日随机事件的抽取与结算。docs/06-progression.md §5。
//
// 纯函数：进 manager + fighters + rng，出新的 manager + fighters + 一行给玩家看的文案。
// 「送一只斗士」这种需要生成新斗士的事件，由调用方通过 `spawnFighter` 注入 ——
// domain/progression 不该反过来依赖 domain/fighter。

import {
  DAILY_EVENTS,
  DAILY_EVENT_CHANCE,
  EVENT_EFFECTS,
  type DailyEventKind,
} from '../../data/events'
import type { Fighter } from '../../models/Fighter'
import type { Manager } from '../../models/Manager'
import type { Rng } from '../rng'

export interface DailyEventOutcome {
  kind: DailyEventKind
  title: string
  /** 中文正文（已填好占位符） */
  text: string
  /**
   * 正文模板的参数，给其他语言重新渲染用（i18n/glossary/ludus.ts 的 ludusEventText）。
   * 键：a / b / name 是斗士名，gold / amount / prestige / influence 是数值。
   */
  params: Record<string, string | number>
  tone: 'good' | 'bad' | 'neutral'
}

export interface RollEventInput {
  manager: Manager
  fighters: readonly Fighter[]
  rng: Rng
  /** 触发「神秘陌生人」时用来造一只白送的斗士 */
  spawnFighter: () => Fighter
}

export interface RollEventOutput {
  manager: Manager
  fighters: readonly Fighter[]
  event?: DailyEventOutcome
}

function fill(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{([^{}]+)\}/g, (m, k: string) => vars[k] ?? m)
}

function onRoster(f: Fighter): boolean {
  return f.status !== 'dead' && f.status !== 'retired'
}

/** 按权重抽一件事。返回 undefined 表示今天什么也没发生。 */
function drawEvent(rng: Rng) {
  if (rng.next() >= DAILY_EVENT_CHANCE) return undefined
  const total = DAILY_EVENTS.reduce((a, e) => a + e.weight, 0)
  let roll = rng.next() * total
  for (const e of DAILY_EVENTS) {
    if (roll < e.weight) return e
    roll -= e.weight
  }
  return DAILY_EVENTS[DAILY_EVENTS.length - 1]
}

export function rollDailyEvent(input: RollEventInput): RollEventOutput {
  const def = drawEvent(input.rng)
  if (!def) return { manager: input.manager, fighters: input.fighters }

  let manager = input.manager
  let fighters = input.fighters
  const vars: Record<string, string> = {}
  const params: Record<string, string | number> = {}

  const injure = (ids: ReadonlySet<string>, days: number) =>
    fighters.map((f) =>
      ids.has(f.id) ? { ...f, status: 'injured' as const, injuryDaysLeft: days } : f,
    )

  switch (def.kind) {
    case 'patron':
      manager = { ...manager, gold: manager.gold + EVENT_EFFECTS.patronGold }
      vars.金 = String(EVENT_EFFECTS.patronGold)
      params.gold = EVENT_EFFECTS.patronGold
      break

    case 'fire':
      manager = { ...manager, lifestock: manager.lifestock - EVENT_EFFECTS.fireLifestock }
      vars.数 = String(EVENT_EFFECTS.fireLifestock)
      params.amount = EVENT_EFFECTS.fireLifestock
      break

    case 'senator':
      manager = { ...manager, prestige: manager.prestige + EVENT_EFFECTS.senatorPrestige }
      vars.声 = String(EVENT_EFFECTS.senatorPrestige)
      params.prestige = EVENT_EFFECTS.senatorPrestige
      break

    case 'investor':
      manager = { ...manager, influence: manager.influence + EVENT_EFFECTS.investorInfluence }
      vars.影 = String(EVENT_EFFECTS.investorInfluence)
      params.influence = EVENT_EFFECTS.investorInfluence
      break

    case 'stranger': {
      const gift = input.spawnFighter()
      fighters = [...fighters, gift]
      vars.名 = gift.name
      params.name = gift.name
      break
    }

    case 'physician': {
      const hurt = fighters.filter((f) => f.status === 'injured')
      // 没人受伤就没这出戏 —— 当作今天无事发生
      if (hurt.length === 0) return { manager: input.manager, fighters: input.fighters }
      const lucky = input.rng.pick(hurt)
      fighters = fighters.map((f) => (f.id === lucky.id ? stripInjury(f) : f))
      vars.名 = lucky.name
      params.name = lucky.name
      break
    }

    case 'brawl': {
      const able = fighters.filter((f) => onRoster(f) && f.status === 'healthy')
      // 打架得有两个人
      if (able.length < 2) return { manager: input.manager, fighters: input.fighters }
      const [x, y] = input.rng.sampleN(able, 2)
      fighters = injure(new Set([x.id, y.id]), EVENT_EFFECTS.brawlInjuryDays)
      vars.甲 = x.name
      vars.乙 = y.name
      params.a = x.name
      params.b = y.name
      break
    }

    case 'plague': {
      const able = fighters.filter((f) => onRoster(f) && f.status === 'healthy')
      if (able.length === 0) return { manager: input.manager, fighters: input.fighters }
      fighters = injure(new Set(able.map((f) => f.id)), EVENT_EFFECTS.plagueInjuryDays)
      break
    }
  }

  return {
    manager,
    fighters,
    event: {
      kind: def.kind,
      title: def.title,
      text: fill(def.text, vars),
      params,
      tone: def.tone,
    },
  }
}

/** 摘掉伤病字段 —— Firestore 不收 undefined，得真删。 */
function stripInjury(f: Fighter): Fighter {
  const rest = { ...f }
  delete rest.injuryDaysLeft
  return { ...rest, status: 'healthy' }
}
