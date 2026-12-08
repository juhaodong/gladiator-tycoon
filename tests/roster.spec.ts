// 床位与出手回归。[补全] —— docs 没有这一块，见 docs/99 §7.12。
//
// 这一刀的意义在于：床位一封顶，「招不招」才第一次成为一个决定。

import { describe, expect, it } from 'vitest'

import { MARKET_PRICE } from '../src/data/market'
import { ASK_TIERS, BARRACKS_TIERS, BROKER_RATE, LISTING_DAYS, RESALE } from '../src/data/roster'
import { generateFighter } from '../src/domain/fighter/generate'
import {
  advanceDay,
  askOptions,
  barracksState,
  brokerPrice,
  resaleValue,
  canTakeAnother,
  deployable,
  isListed,
  makeListing,
  occupiedBeds,
  resolveListings,
  type FighterListing,
} from '../src/domain/progression'
import { Rng } from '../src/domain/rng'
import type { Fighter } from '../src/models/Fighter'
import type { Manager } from '../src/models/Manager'

function manager(patch: Partial<Manager> = {}): Manager {
  return {
    name: '测试经理',
    age: 28,
    gold: 5000,
    lifestock: 500,
    prestige: 0,
    influence: 50,
    audience: 100,
    socialStatus: 1,
    dayIndex: 1,
    ...patch,
  }
}

function roster(n: number, patch: Partial<Fighter> = {}): Fighter[] {
  const rng = new Rng(42)
  return Array.from({ length: n }, () => ({ ...generateFighter(rng), ...patch }))
}

function day(
  m: Manager,
  fs: readonly Fighter[],
  listings?: readonly FighterListing[],
  rng = new Rng(1),
) {
  return {
    manager: m,
    fighters: fs,
    listings,
    rng,
    spawnFighter: () => generateFighter(new Rng(2)),
  }
}

describe('床位', () => {
  it('开局六张床', () => {
    expect(barracksState(0, []).beds).toBe(BARRACKS_TIERS[0].beds)
    expect(barracksState(0, []).free).toBe(6)
  })

  it('死人和退役的不占床', () => {
    const fs = [...roster(3), ...roster(2, { status: 'retired' }), ...roster(1, { status: 'dead' })]
    expect(occupiedBeds(fs)).toBe(3)
  })

  it('伤员照样占床 —— 躺着也得有地方躺', () => {
    expect(occupiedBeds(roster(4, { status: 'injured', injuryDaysLeft: 2 }))).toBe(4)
  })

  it('住满了就招不了人，原因说得清楚', () => {
    const full = canTakeAnother(0, roster(6), 99999, 300)
    expect(full.ok).toBe(false)
    expect(full.reasons[0]).toContain('住满')
  })

  it('钱不够和床不够会同时列出来', () => {
    const c = canTakeAnother(0, roster(6), 10, 300)
    expect(c.reasons).toHaveLength(2)
  })

  it('有床有钱就能招', () => {
    expect(canTakeAnother(0, roster(3), 5000, 300).ok).toBe(true)
  })

  it('老存档人比床多 —— 不赶人，只是招不了新的', () => {
    const st = barracksState(0, roster(9))
    expect(st.over).toBe(true)
    expect(st.free).toBe(0)
    const c = canTakeAnother(0, roster(9), 99999, 300)
    expect(c.ok).toBe(false)
    expect(c.reasons[0]).toContain('超编')
  })

  it('扩建一档多几张床', () => {
    expect(barracksState(1, []).beds).toBe(10)
    expect(barracksState(3, []).beds).toBe(20)
    expect(barracksState(0, []).nextTier?.cost).toBe(BARRACKS_TIERS[1].cost)
    expect(barracksState(3, []).nextTier).toBeUndefined()
  })
})

describe('三条出路的定价', () => {
  const [f] = roster(1)

  it('中介压价最狠，但必成', () => {
    expect(brokerPrice(f)).toBe(Math.round(resaleValue(f) * BROKER_RATE))
    expect(brokerPrice(f)).toBeLessThan(resaleValue(f))
  })

  it('行情价挂在市场买价上：新人卖半价，赢过练过的更值钱，带伤压价', () => {
    const fresh = { ...f, record: { fights: 0, wins: 0, goldEarned: 0 }, trainedCount: 0 }
    expect(resaleValue(fresh)).toBe(Math.round(MARKET_PRICE[f.rare] * RESALE.baseShare))
    const vet = { ...fresh, record: { fights: 12, wins: 10, goldEarned: 0 }, trainedCount: 5 }
    expect(resaleValue(vet)).toBeGreaterThan(resaleValue(fresh))
    expect(resaleValue({ ...vet, status: 'injured' as const })).toBeLessThan(resaleValue(vet))
  })

  it('倒卖不赚钱：赢满、练满的普通人，挂高价也不超过当初的买价太多', () => {
    const maxed = {
      ...f,
      rare: '普通' as const,
      record: { fights: 40, wins: 40, goldEarned: 0 },
      trainedCount: 0,
    }
    // 市价那一档（= 行情价）低于买价
    expect(askOptions(maxed)[1].price).toBeLessThan(MARKET_PRICE['普通'])
  })

  it('市价那一档就是页面上写的行情价', () => {
    expect(askOptions(f)[1].price).toBe(resaleValue(f))
  })

  it('挂市场三档：越贵越难出手', () => {
    const opts = askOptions(f)
    expect(opts).toHaveLength(3)
    for (let i = 1; i < opts.length; i++) {
      expect(opts[i].price).toBeGreaterThan(opts[i - 1].price)
      expect(opts[i].dailyChance).toBeLessThan(opts[i - 1].dailyChance)
    }
  })

  it('最便宜的挂价也比中介高 —— 否则挂牌毫无意义', () => {
    expect(askOptions(f)[0].price).toBeGreaterThan(brokerPrice(f))
  })

  it('给出挂满一轮的总把握，高价档明显不保险', () => {
    const [cheap, , greedy] = askOptions(f)
    expect(cheap.chanceWithin).toBeGreaterThan(0.95)
    expect(greedy.chanceWithin).toBeLessThan(0.6)
  })
})

describe('挂牌结算', () => {
  it('卖掉了就连人带钱一起结', () => {
    const fs = roster(2)
    const listing = makeListing(fs[0], 'cheap')
    // 贱卖 55%/天，seed 挑一个必中的
    let out = resolveListings([listing], fs, new Rng(1))
    for (let seed = 2; out.sold.length === 0 && seed < 200; seed++) {
      out = resolveListings([listing], fs, new Rng(seed))
    }
    expect(out.sold).toHaveLength(1)
    expect(out.gold).toBe(listing.askPrice)
    expect(out.remaining).toHaveLength(0)
  })

  it('没卖掉就少一天', () => {
    const fs = roster(1)
    const listing = makeListing(fs[0], 'greedy') // 10%/天，多数种子不中
    let out = resolveListings([listing], fs, new Rng(1))
    for (let seed = 2; out.remaining.length === 0 && seed < 200; seed++) {
      out = resolveListings([listing], fs, new Rng(seed))
    }
    expect(out.remaining[0].daysLeft).toBe(LISTING_DAYS - 1)
  })

  it('挂满没人要就撤牌，人留下，一分钱没有', () => {
    const fs = roster(1)
    const almost: FighterListing = { ...makeListing(fs[0], 'greedy'), daysLeft: 1 }
    let out = resolveListings([almost], fs, new Rng(1))
    for (let seed = 2; out.expired.length === 0 && seed < 400; seed++) {
      out = resolveListings([almost], fs, new Rng(seed))
    }
    expect(out.expired).toHaveLength(1)
    expect(out.gold).toBe(0)
    expect(out.remaining).toHaveLength(0)
  })

  it('人已经不在了（战死）—— 牌子跟着作废，不会凭空生钱', () => {
    const fs = roster(1)
    const ghost = makeListing({ ...fs[0], id: 'gone' }, 'cheap')
    const out = resolveListings([ghost], fs, new Rng(1))
    expect(out.sold).toHaveLength(0)
    expect(out.remaining).toHaveLength(0)
    expect(out.gold).toBe(0)
  })

  it('贱卖长期确实比高价出手快', () => {
    const fs = roster(1)
    let cheapSold = 0
    let greedySold = 0
    for (let seed = 1; seed <= 400; seed++) {
      if (resolveListings([makeListing(fs[0], 'cheap')], fs, new Rng(seed)).sold.length) cheapSold++
      if (resolveListings([makeListing(fs[0], 'greedy')], fs, new Rng(seed)).sold.length)
        greedySold++
    }
    expect(cheapSold).toBeGreaterThan(greedySold * 2)
  })
})

describe('挂着的人不能出战', () => {
  it('deployable 把挂牌的排除掉', () => {
    const fs = roster(4)
    const listings = [makeListing(fs[1], 'market')]
    expect(deployable(fs, listings)).toHaveLength(3)
    expect(isListed(listings, fs[1].id)).toBe(true)
    expect(isListed(listings, fs[0].id)).toBe(false)
  })

  it('伤员和挂牌的一起排除', () => {
    const healthy = roster(2)
    const hurt = roster(2, { status: 'injured', injuryDaysLeft: 1 })
    const fs = [...healthy, ...hurt]
    expect(deployable(fs, [makeListing(healthy[0], 'cheap')])).toHaveLength(1)
  })
})

describe('收工时一起结算', () => {
  it('卖出去的钱进账，人离开名册', () => {
    const fs = roster(3)
    const listing = makeListing(fs[0], 'cheap')

    // 扫到一个当天成交的种子
    let out = advanceDay(day(manager(), fs, [listing], new Rng(1)))
    for (let seed = 2; out.report.listings.sold.length === 0 && seed < 300; seed++) {
      out = advanceDay(day(manager(), fs, [listing], new Rng(seed)))
    }

    expect(out.report.listings.sold).toHaveLength(1)
    expect(out.fighters.some((f) => f.id === fs[0].id)).toBe(false)
    expect(out.manager.gold).toBeGreaterThan(manager().gold)
    expect(out.listings).toHaveLength(0)
  })

  it('挂着的那天照样吃饭 —— 人还在院里', () => {
    const fs = roster(4)
    const { report } = advanceDay(day(manager(), fs, [makeListing(fs[0], 'greedy')]))
    expect(report.lifestockCost).toBe(8) // 4 人 × 2，挂牌的那个也算
  })

  it('没有挂牌时结算是空的', () => {
    const { report } = advanceDay(day(manager(), roster(3)))
    expect(report.listings.sold).toHaveLength(0)
    expect(report.listings.gold).toBe(0)
  })
})

describe('三档要价的表本身', () => {
  it('概率与倍率都单调，别手滑写反', () => {
    for (let i = 1; i < ASK_TIERS.length; i++) {
      expect(ASK_TIERS[i].rate).toBeGreaterThan(ASK_TIERS[i - 1].rate)
      expect(ASK_TIERS[i].dailyChance).toBeLessThan(ASK_TIERS[i - 1].dailyChance)
    }
  })
})
