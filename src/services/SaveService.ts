// Save 业务层。负责创建新存档、读、加斗士、扣 gold、改斗士状态、日推进。
// repo 注入式，方便单测换 mock。

import { AUDIENCE } from '../data/audience'
import { GAME_CONSTANTS } from '../data/constants'
import { FUNERAL } from '../data/progression'
import {
  advanceDay as advanceDayPure,
  applySettlement,
  barracksState,
  brokerPrice,
  makeListing,
  applyTraining,
  markSeen,
  claimSeason,
  closeSeasonIfDue,
  busyFighterIds,
  quoteTraining,
  type TrainingBlock,
  type TrainingTarget,
  checkExpedition,
  quoteEstate,
  quoteUpgrade,
  repay as repayPure,
  startExpedition,
  startingFacilities,
  upgraded,
  type BattleSettlement,
  type DailyReport,
  type Debt,
} from '../domain/progression'
import { FACILITIES, type FacilityKey } from '../data/facilities'
import { EXPEDITIONS, type ExpeditionKind } from '../data/expeditions'
import { BARRACKS_TIERS, type AskKey } from '../data/roster'
import type { StoryBeatId } from '../data/story'
import type { SeasonBoonId } from '../data/season'
import { generateFighter } from '../domain/fighter/generate'
import { Rng, hashSeed, randomSeed } from '../domain/rng'
import type { Fighter } from '../models/Fighter'
import type { Save } from '../models/Save'
import { SAVE_SCHEMA_VERSION } from '../models/Save'
import type { SaveRepository } from '../repositories/SaveRepository'
import { LudusError } from './LudusError'
import { rosterNames } from './RecruitService'

export { LudusError } from './LudusError'

/** 训练被拦下的原因（中文）。界面按 issue code 换语言，见 i18n/glossary/ludus-data.ts */
const TRAINING_BLOCK_ZH: Record<TrainingBlock, string> = {
  noHall: '还没建训练机构',
  noSlots: '今天的训练名额用完了',
  trainedToday: '这个人今天已经练过了',
  notHealthy: '伤员、挂牌和出远门的人练不了',
  capped: '这一项已经练到顶了',
  gold: '金币不够',
}

export function emptySave(ownerId: string, managerName: string): Save {
  const now = Date.now()
  return {
    ownerId,
    createdAt: now,
    updatedAt: now,
    schemaVersion: SAVE_SCHEMA_VERSION,
    facilities: startingFacilities(),
    manager: {
      name: managerName,
      age: 28,
      gold: GAME_CONSTANTS.STARTING_GOLD,
      lifestock: GAME_CONSTANTS.STARTING_LIFESTOCK,
      prestige: 0,
      influence: GAME_CONSTANTS.STARTING_INFLUENCE,
      audience: GAME_CONSTANTS.STARTING_AUDIENCE,
      satisfaction: AUDIENCE.DEFAULT_SATISFACTION,
      socialStatus: 1,
      dayIndex: 1,
    },
    fighters: [],
    settings: {},
  }
}

/**
 * 把欠款写回存档。**必须走这个函数** —— Firestore 不接受 undefined 字段值，
 * 直接 `{ ...save, debt: undefined }` 写进去会报错，
 * 而 `{ ...save }` 又会把还清了的旧债留在文档里。
 */
function withDebt(save: Save, debt: Debt | undefined): Save {
  if (debt) return { ...save, debt }
  const next = { ...save }
  delete next.debt
  return next
}

export class SaveService {
  private repo: SaveRepository

  constructor(repo: SaveRepository) {
    this.repo = repo
  }

  async loadOrCreate(ownerId: string, managerName: string): Promise<Save> {
    const existing = await this.repo.load(ownerId)
    if (existing) return existing
    const fresh = emptySave(ownerId, managerName)
    await this.repo.upsert(fresh)
    return fresh
  }

  async load(ownerId: string): Promise<Save | null> {
    return this.repo.load(ownerId)
  }

  async save(save: Save): Promise<void> {
    await this.repo.upsert(save)
  }

  /**
   * 入册一名斗士并扣钱。
   *
   * `cost` 必须能覆盖 —— 盲抽是固定的 300，奴隶市场是按稀有度明码标价的。
   * 早先这里把 RECRUIT_COST 写死在函数体里，接市场的时候才发现所有人都按 300 收费。
   */
  async addFighter(
    save: Save,
    f: Fighter,
    cost: number = GAME_CONSTANTS.RECRUIT_COST,
    patch: Partial<Save> = {},
  ): Promise<Save> {
    const next: Save = {
      ...save,
      ...patch,
      fighters: [...save.fighters, f],
      manager: { ...save.manager, gold: save.manager.gold - cost },
    }
    await this.repo.upsert(next)
    return next
  }

  async updateFighter(save: Save, fighterId: string, patch: Partial<Fighter>): Promise<Save> {
    const next: Save = {
      ...save,
      fighters: save.fighters.map((f) => (f.id === fighterId ? { ...f, ...patch } : f)),
    }
    await this.repo.upsert(next)
    return next
  }

  /**
   * 把一场战斗的结算 delta 落到存档上（加钱、加声望、重算社会地位）。
   * 不写 repo —— 战后流程还要改斗士状态，由 BattleService 统一收口成一次 upsert。
   */
  applySettlement(save: Save, settlement: BattleSettlement): { save: Save; statusUp?: number } {
    const { manager, statusUp } = applySettlement(save.manager, settlement)
    return { save: { ...save, manager }, statusUp }
  }

  /**
   * 收工进入下一日：影响力自然增长、斗士吃喝、伤员静养一天、掷一次随机事件。
   * 事件的 rng 由 (ownerId, dayIndex) 派生 —— 同一天重放结果一致。
   * `spawnFighter` 由调用方注入（「神秘陌生人」会白送一只）。
   */
  async advanceDay(
    save: Save,
    spawnFighter: () => Fighter,
  ): Promise<{ save: Save; report: DailyReport }> {
    const { manager, fighters, listings, debt, expeditions, report } = advanceDayPure({
      manager: save.manager,
      fighters: save.fighters,
      facilities: save.facilities,
      listings: save.listings,
      debt: save.debt,
      expeditions: save.expeditions,
      rng: new Rng(hashSeed(`day:${save.ownerId}:${save.manager.dayIndex}`)),
      // 「神秘陌生人」也要避开重名。调用方传进来的闭包不认识名册，在这儿补上。
      spawnFighter: () => {
        const f = spawnFighter()
        const taken = rosterNames(save)
        if (!taken.has(f.name)) return f
        return generateFighter(new Rng(randomSeed()), {
          rare: f.rare,
          recruitedAt: save.manager.dayIndex,
          avoidNames: taken,
        })
      },
      // 俘虏走和招募一样的生成器，只是稀有度由远征那边定
      spawnCaptive: (rare) =>
        generateFighter(new Rng(randomSeed()), {
          rare,
          recruitedAt: save.manager.dayIndex,
          avoidNames: rosterNames(save),
        }),
      freeBeds: barracksOf(save).free,
    })
    // 新的一天，昨天打过的场次记录作废
    const next: Save = withDebt(
      {
        ...save,
        manager,
        fighters: [...fighters],
        listings: [...listings],
        expeditions: [...expeditions],
        playedMatchIds: [],
        boughtMarketIds: [],
      },
      debt,
    )
    if (report.lostAbroad.length > 0) {
      next.story = {
        ...(next.story ?? {}),
        fallen: (next.story?.fallen ?? 0) + report.lostAbroad.length,
      }
    }
    if (report.finance.bankrupt) next.bankruptAt = manager.dayIndex
    // 第 30 天收工 = 这一季落幕：折成一条赛季记录，等玩家在主页挑奖赏（docs/06 §6）
    const closed =
      next.bankruptAt === undefined ? closeSeasonIfDue(next, save.manager.dayIndex) : next
    await this.repo.upsert(closed)
    return { save: closed, report }
  }

  /**
   * 破产之后从头再来。**先删后建** —— 直接 upsert 一份新档会留下旧字段
   * （debt / bankruptAt / listings 都是可选字段，展开不到就不会被覆盖掉）。
   */
  async restart(ownerId: string, managerName: string): Promise<Save> {
    await this.repo.delete(ownerId)
    const fresh = emptySave(ownerId, managerName)
    await this.repo.upsert(fresh)
    return fresh
  }

  /**
   * 还债。给多少还多少 —— 不强制一次还清，因为玩家常常只想把利息压下去。
   * 还清之后期限一并销掉：下次再借是新的 15 天。
   */
  async repayDebt(save: Save, amount: number): Promise<Save> {
    const r = repayPure(save.manager.gold, save.debt, amount)
    if (r.paid <= 0) return save
    const next = withDebt({ ...save, manager: { ...save.manager, gold: r.gold } }, r.debt)
    await this.repo.upsert(next)
    return next
  }

  /**
   * 为阵亡斗士办一场葬礼。docs/06 §4.3：破费换观众好感，也换玩家心里那点交代。
   * 钱不够就只能草草处理 —— 调用方先用 canAffordFuneral 判断。
   */
  async holdFuneral(save: Save): Promise<Save> {
    if (!canAffordFuneral(save))
      throw new LudusError('办不起葬礼 —— 金币或生活用品不够', [{ code: 'save.funeral' }])
    const next: Save = {
      ...save,
      manager: {
        ...save.manager,
        gold: save.manager.gold - FUNERAL.goldCost,
        lifestock: save.manager.lifestock - FUNERAL.lifestockCost,
        audience: save.manager.audience + FUNERAL.audienceGain,
      },
    }
    await this.repo.upsert(next)
    return next
  }

  /** 升一级设施。钱不够就抛错 —— 调用方先用 quoteUpgrade 判断。 */
  async upgradeFacility(save: Save, key: FacilityKey): Promise<Save> {
    const quote = quoteUpgrade(save.facilities, key, save.manager.gold)
    if (!quote.ok) {
      throw new LudusError(
        `${FACILITIES[key].name}升不了：${quote.reasons.join('；')}`,
        quote.issues,
        { code: 'facility.blocked', params: { facility: key } },
      )
    }
    const next: Save = {
      ...save,
      facilities: upgraded(save.facilities, key),
      manager: { ...save.manager, gold: save.manager.gold - quote.cost },
    }
    await this.repo.upsert(next)
    return next
  }

  /** 扩建宿舍，多几张床。 */
  /** 扩建庄园 —— 生活用品的唯一产地。 */
  async expandEstate(save: Save): Promise<Save> {
    const q = quoteEstate(save.manager.estateTier, save.manager.gold)
    if (!q.ok || !q.next) {
      throw new LudusError(
        q.reason ?? '田产已经到顶了',
        q.issue ? [q.issue] : [{ code: 'estate.maxed' }],
      )
    }
    const out: Save = {
      ...save,
      manager: {
        ...save.manager,
        estateTier: (save.manager.estateTier ?? 0) + 1,
        gold: save.manager.gold - q.cost,
      },
    }
    await this.repo.upsert(out)
    return out
  }

  /** 派一支队伍出远门。人不在院里就打不了赛程 —— 那正是这件事的代价。 */
  async sendExpedition(
    save: Save,
    kind: ExpeditionKind,
    fighterIds: readonly string[],
  ): Promise<Save> {
    const squad = save.fighters.filter((f) => fighterIds.includes(f.id))
    const gate = checkExpedition({
      def: EXPEDITIONS[kind],
      squad,
      influence: save.manager.influence,
      away: busyFighterIds(save),
    })
    if (!gate.ok) throw new LudusError(gate.reasons.join('；'), gate.issues)
    const exp = startExpedition({ kind, fighterIds, dayIndex: save.manager.dayIndex })
    const out: Save = { ...save, expeditions: [...(save.expeditions ?? []), exp] }
    await this.repo.upsert(out)
    return out
  }

  /**
   * 训练一次：扣钱、涨一项、这个人今天就算花掉了（trainedDay）。
   * 条件全在 quoteTraining 里，界面也用它决定按钮能不能点。
   */
  async trainFighter(save: Save, fighterId: string, target: TrainingTarget): Promise<Save> {
    const f = save.fighters.find((x) => x.id === fighterId)
    if (!f) throw new LudusError('查无此人', [{ code: 'fighter.notFound' }])
    const q = quoteTraining(save, f, target)
    if (!q.ok) {
      throw new LudusError(
        q.blocks.map((b) => TRAINING_BLOCK_ZH[b]).join('；'),
        q.blocks.map((b) => ({ code: `training.${b}` as const })),
      )
    }
    const trained = applyTraining(f, target, save.manager.dayIndex)
    const out: Save = {
      ...save,
      fighters: save.fighters.map((x) => (x.id === f.id ? trained : x)),
      manager: { ...save.manager, gold: save.manager.gold - q.cost },
      guide: { ...(save.guide ?? {}), trained: true },
    }
    await this.repo.upsert(out)
    return out
  }

  /** 一段剧情 / 提示演完了：记下来，有奖励就发。 */
  async markStory(save: Save, id: StoryBeatId): Promise<Save> {
    const out = markSeen(save, id)
    if (out !== save) await this.repo.upsert(out)
    return out
  }

  /** 赛季结算挑了一份奖赏 */
  async claimSeason(save: Save, season: number, boon: SeasonBoonId): Promise<Save> {
    const out = claimSeason(save, season, boon)
    if (out !== save) await this.repo.upsert(out)
    return out
  }

  async expandBarracks(save: Save): Promise<Save> {
    const tier = save.manager.barracksTier ?? 0
    const next = BARRACKS_TIERS[tier + 1]
    if (!next) throw new LudusError('宿舍已经扩到头了', [{ code: 'barracks.maxed' }])
    if (save.manager.gold < next.cost) {
      throw new LudusError(`扩建要 ${next.cost} 金币（现有 ${save.manager.gold}）`, [
        { code: 'barracks.gold', params: { cost: next.cost, gold: save.manager.gold } },
      ])
    }
    const out: Save = {
      ...save,
      manager: {
        ...save.manager,
        barracksTier: tier + 1,
        gold: save.manager.gold - next.cost,
      },
    }
    await this.repo.upsert(out)
    return out
  }

  /** 卖给中介：当日成交，价低，但立刻腾出床位。 */
  async sellToBroker(save: Save, fighterId: string): Promise<{ save: Save; price: number }> {
    const f = save.fighters.find((x) => x.id === fighterId)
    if (!f) throw new LudusError('查无此人', [{ code: 'fighter.notFound' }])
    if (save.listings?.some((l) => l.fighterId === fighterId)) {
      throw new LudusError('这个人还挂在市场上 —— 先撤牌', [{ code: 'fighter.listedSell' }])
    }
    const price = brokerPrice(f)
    const out: Save = {
      ...save,
      fighters: save.fighters.filter((x) => x.id !== fighterId),
      manager: { ...save.manager, gold: save.manager.gold + price },
    }
    await this.repo.upsert(out)
    return { save: out, price }
  }

  /** 挂到奴隶市场。人还在院里占床吃饭，但不能出战，也不一定卖得掉。 */
  async listOnMarket(save: Save, fighterId: string, askKey: AskKey): Promise<Save> {
    const f = save.fighters.find((x) => x.id === fighterId)
    if (!f) throw new LudusError('查无此人', [{ code: 'fighter.notFound' }])
    if (save.listings?.some((l) => l.fighterId === fighterId))
      throw new LudusError('已经挂着了', [{ code: 'fighter.alreadyListed' }])
    const out: Save = {
      ...save,
      listings: [...(save.listings ?? []), makeListing(f, askKey)],
    }
    await this.repo.upsert(out)
    return out
  }

  /** 撤牌，人留下。挂过的天数不退。 */
  async unlist(save: Save, fighterId: string): Promise<Save> {
    const out: Save = {
      ...save,
      listings: (save.listings ?? []).filter((l) => l.fighterId !== fighterId),
    }
    await this.repo.upsert(out)
    return out
  }

  /** 退役：一分钱不给，但立刻腾床。卖不掉又养不起时的最后一条路。 */
  async retireFighter(save: Save, fighterId: string): Promise<Save> {
    const out: Save = {
      ...save,
      listings: (save.listings ?? []).filter((l) => l.fighterId !== fighterId),
      fighters: save.fighters.map((f) =>
        f.id === fighterId ? { ...f, status: 'retired' as const } : f,
      ),
    }
    await this.repo.upsert(out)
    return out
  }

  /** 调试 / 测试用 — 给经理面板加金币。正式收入走赛事奖金（见 applySettlement）。 */
  async grantGold(save: Save, amount: number): Promise<Save> {
    const next: Save = {
      ...save,
      manager: { ...save.manager, gold: save.manager.gold + amount },
    }
    await this.repo.upsert(next)
    return next
  }

  /**
   * 记一笔引导标记。只写"发生过什么"（信看过了 / 单子收起了 / 自办过了）。
   *
   * 注意不能写 undefined —— Firestore 会拒收 undefined 字段值，
   * 所以这里只合并调用方明确给出的键。
   */
  async markGuide(
    save: Save,
    patch: { letterSeen?: boolean; dismissed?: boolean; hosted?: boolean },
  ): Promise<Save> {
    const next: Save = { ...save, guide: { ...(save.guide ?? {}), ...patch } }
    await this.repo.upsert(next)
    return next
  }

  async removeFighter(save: Save, fighterId: string): Promise<Save> {
    const next: Save = {
      ...save,
      fighters: save.fighters.filter((f) => f.id !== fighterId),
    }
    await this.repo.upsert(next)
    return next
  }
}

export function canAffordFuneral(save: Save): boolean {
  return save.manager.gold >= FUNERAL.goldCost && save.manager.lifestock >= FUNERAL.lifestockCost
}

/** 名册容量。UI 与 RecruitService 都问这个。 */
export function barracksOf(save: Save) {
  return barracksState(save.manager.barracksTier ?? 0, save.fighters)
}
