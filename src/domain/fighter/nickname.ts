// 绰号的取法。
//
// **存不存**这件事想清楚了再写的：
//   绰号由「最突出的属性」决定，而属性是**会变的**（技能、训练、buff）。
//   如果每次读都现算，一个人练完体质就会从「疾风」变成「铁砧」——
//   名字跟着数值漂，那就不是名字了。
//
// 所以：新斗士在出生时算一次、**存进 Fighter.nickname**；
// 老存档没有这个字段的，读的时候现算一个 —— 他们的属性眼下也不会再动，
// 现算和当初算出来的是同一个。

import { EPITHET_MODIFIERS, EPITHET_NOUNS } from '../../data/nicknames'
import type { Fighter } from '../../models/Fighter'
import { hashSeed } from '../rng'

/** 六维里最高的那一项的下标。并列时取靠前的 —— 要的是确定，不是公平。 */
export function standoutProperty(properties: readonly number[]): number {
  let best = 0
  for (let i = 1; i < properties.length; i++) {
    if ((properties[i] ?? 0) > (properties[best] ?? 0)) best = i
  }
  return best
}

/** 按属性与种子算一个绰号。同样的输入永远得到同一个。 */
export function makeNickname(properties: readonly number[], seed: string): string {
  const i = standoutProperty(properties)
  const nouns = EPITHET_NOUNS[i] ?? EPITHET_NOUNS[0]
  const h = hashSeed(seed)
  // 定语和名号各用一个偏移，否则两个池长度相近时会锁死成固定搭配
  const noun = nouns[h % nouns.length]
  const mod = EPITHET_MODIFIERS[Math.floor(h / nouns.length) % EPITHET_MODIFIERS.length]
  return `${mod}${noun}`
}

/** 读一个斗士的绰号。存过就用存的，没存过（老存档）就现算。 */
export function nicknameOf(f: Fighter): string {
  return f.nickname ?? makeNickname(f.properties, f.id)
}

/** 「「沉默的磐石」马库斯·磐石」—— 完整称谓，用在讣告、结算这些正式场合。 */
export function fullTitle(f: Fighter): string {
  return `「${nicknameOf(f)}」${f.name}·${f.familyName}`
}

export interface NicknameParts {
  /** 定语，EPITHET_MODIFIERS 里的原词（如「沉默的」） */
  modifier: string
  /** 名号，EPITHET_NOUNS 里的原词（如「磐石」） */
  noun: string
}

const ALL_NOUNS: ReadonlySet<string> = new Set(EPITHET_NOUNS.flat())

/**
 * 把一个中文绰号拆回「定语 + 名号」。给显示层翻译用 —— 存档里只存了拼好的中文串，
 * 而串是由两张表拼出来的，拆回去是确定的。拆不开（表改过、手工改过）返回 null，
 * 调用方原样显示即可。
 */
export function nicknameParts(nickname: string): NicknameParts | null {
  for (const modifier of EPITHET_MODIFIERS) {
    if (!nickname.startsWith(modifier)) continue
    const noun = nickname.slice(modifier.length)
    if (ALL_NOUNS.has(noun)) return { modifier, noun }
  }
  return null
}
