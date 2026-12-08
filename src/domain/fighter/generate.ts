// 斗士生成。复刻 docs/01-fighter-system.md §9 的流程（修正了文化加成时机）。

import type { Fighter, Gender } from '../../models/Fighter'
import type { ProficiencyIndex, ProficiencyVector } from '../../data/proficiencies'
import type { PropertyVector } from '../../data/properties'
import type { Rare, RareType } from '../../data/rares'

import { RARES, RARE_ROLL, getRare } from '../../data/rares'
import { makeNickname } from './nickname'
import { CULTURES } from '../../data/cultures'
import { COMMON_SKILLS, getSkill } from '../../data/skills'
import { TALENTS } from '../../data/talents'
import { GIVEN_NAMES, FAMILY_NAMES } from '../../data/names'
import { PROFESSIONS, CHILD_HOODS, ADULT_HOODS, REASONS, CHASES } from '../../data/stories'
import type { Rng } from '../rng'

function rollRare(rng: Rng): Rare {
  // 阈值匹配 — 详见 docs/07 §2 / docs/99 §1.4。
  const r = rng.int(RARE_ROLL.min, RARE_ROLL.max)
  const found = RARES.find((rare) => rare.threshold >= r)
  return found ?? RARES[0]
}

function rollVector6(rng: Rng, baseline: number): PropertyVector {
  // 每项 Random(baseline*0.5, baseline*1.5)，整数。
  const min = Math.floor(baseline * 0.5)
  const max = Math.ceil(baseline * 1.5)
  const vals: number[] = []
  for (let i = 0; i < 6; i++) vals.push(rng.int(min, max))
  // 随机一项 += baseline/2（突出项）
  const standout = rng.int(0, 5)
  vals[standout] += Math.floor(baseline / 2)
  return vals as unknown as PropertyVector
}

function rollVector7(rng: Rng, baseline: number): ProficiencyVector {
  const min = Math.floor(baseline * 0.5)
  const max = Math.ceil(baseline * 1.5)
  const vals: number[] = []
  for (let i = 0; i < 7; i++) vals.push(rng.int(min, max))
  const standout = rng.int(0, 6)
  vals[standout] += Math.floor(baseline / 2)
  return vals as unknown as ProficiencyVector
}

function applyCultureBonus(properties: PropertyVector, bonus: PropertyVector): PropertyVector {
  return [
    properties[0] + bonus[0],
    properties[1] + bonus[1],
    properties[2] + bonus[2],
    properties[3] + bonus[3],
    properties[4] + bonus[4],
    properties[5] + bonus[5],
  ] as const
}

function highestIndex(arr: ProficiencyVector): ProficiencyIndex {
  let best = 0
  for (let i = 1; i < arr.length; i++) if (arr[i] > arr[best]) best = i
  return best as ProficiencyIndex
}

/**
 * 抽一个不撞车的名字。
 *
 * 先把已用的滤掉再抽，而不是「抽了发现重名就再抽一次」——
 * 后者在名字快用完时会退化成一串无效重试，而且次数还不确定。
 * 池子真的被占满了就只能允许重名：那时候玩家有 100 个斗士，重名是他自找的。
 */
function pickName(rng: Rng, avoid?: ReadonlySet<string>): string {
  if (!avoid || avoid.size === 0) return rng.pick(GIVEN_NAMES)
  const free = GIVEN_NAMES.filter((n) => !avoid.has(n))
  return free.length > 0 ? rng.pick(free) : rng.pick(GIVEN_NAMES)
}

function makeId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  return `fighter_${Date.now()}_${Math.floor(Math.random() * 1e6)}`
}

export interface GenerateOptions {
  recruitedAt?: number
  /**
   * 指定稀有度，跳过 rollRare。奴隶市场用 —— 摊上的稀有度分布和盲抽不一样。
   */
  rare?: RareType
  /**
   * 名册上已经有的名字。抽到重名就重抽 ——
   * 100 个名字、13 个人，按生日悖论有一半以上的概率撞名，
   * 而院子里站着两个「海拉」是分不清的。
   *
   * **只在「现抽」的地方传**（招募、俘虏、随机事件）。
   * 奴隶市场的存货是由 (ownerId, dayIndex) **推导**出来的，
   * 传进去会让摊子随名册变化 —— 那就不确定了。见 docs/99 §7.23。
   */
  avoidNames?: ReadonlySet<string>
  /**
   * 指定 id。默认是 randomUUID，**不确定**；
   * 而市场的存货是由 (ownerId, dayIndex) 推导出来的，同一天刷新一百次得是同一批人，
   * 所以调用方要能把 id 也钉死。见 domain/progression/market.ts。
   */
  id?: string
}

export function generateFighter(rng: Rng, opts: GenerateOptions = {}): Fighter {
  const rare = opts.rare ? getRare(opts.rare) : rollRare(rng)
  const name = pickName(rng, opts.avoidNames)
  const familyName = rng.pick(FAMILY_NAMES)
  const gender: Gender = rng.next() < 0.85 ? '他' : '她' // 70/30 不均，男性偏多符合罗马设定

  const profession = rng.pick(PROFESSIONS)
  const childHood = rng.pick(CHILD_HOODS)
  const adultHood = rng.pick(ADULT_HOODS)
  const reason = rng.pick(REASONS)
  const chase = rng.pick(CHASES)

  const talents = rng.sampleN(TALENTS, rare.talent)

  // 抽技能（强力技能权重 0.5，详见 docs/99 §2.5）
  const skillWeights = COMMON_SKILLS.map((s) => s.weight)
  const skillsRolled = rng.weightedSampleN(COMMON_SKILLS, skillWeights, rare.talent)
  const skillNames = skillsRolled.map((s) => s.name)

  const culture = rng.pick(CULTURES)
  // 文化赠送技能去重叠加
  for (const gifted of culture.giftedSkills) {
    if (!skillNames.includes(gifted)) skillNames.push(gifted)
    // 校验赠送技能存在于技能表（防止打字错）
    getSkill(gifted)
  }

  // 属性 / 熟练度先 roll 再叠加文化加成（视觉一致，与 docs/01 §9 微调一致）
  const rawProps = rollVector6(rng, rare.baseProperty)
  const properties = applyCultureBonus(rawProps, culture.bonus)
  const proficiencies = rollVector7(rng, rare.baseWeapon)

  const preferredWeapon = highestIndex(proficiencies)
  const id = opts.id ?? makeId()

  return {
    id,
    name,
    familyName,
    gender,
    // 出生时定下来就不再改。种子用 id —— 同一个人永远同一个绰号。
    nickname: makeNickname(properties, id),
    rare: rare.type,
    cultureName: culture.name,
    properties,
    proficiencies,
    talents,
    skills: skillNames,
    profession,
    childHood,
    adultHood,
    reason,
    chase,
    preferredWeapon,
    value: rare.baseValue,
    status: 'healthy',
    strategist: 'rule-based',
    recruitedAt: opts.recruitedAt ?? 1,
  }
}

// 用于叙事拼接（保留原型 getName() 风格）— UI 侧调用
export function fighterStory(f: Fighter): string {
  const he = f.gender
  const talentStr = f.talents.join('、')
  const line1 = `${he}曾经是一个${talentStr}的${f.cultureName}${f.profession.name}，${f.profession.describe}`
  const line2 = `${he}在小时候${f.childHood.describe}${f.adultHood.describe}${f.reason.describe}${f.chase.describe}`
  return `${line1}\n${line2}`
}
