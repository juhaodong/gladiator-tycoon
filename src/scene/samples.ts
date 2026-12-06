// 模型工坊用的样本斗士。走正式的生成器，所以工坊里看到的就是游戏里会出现的样子。

import { CULTURES } from '../data/cultures'
import type { RareType } from '../data/rares'
import { portraitOf } from '../domain/avatar/portrait'
import { generateFighter } from '../domain/fighter/generate'
import { Rng } from '../domain/rng'
import { lookOf, type FighterLook } from './fighter/look'

export interface SampleOptions {
  seed: number
  culture?: string
  rare?: RareType
  female?: boolean
}

export function sampleLook({ seed, culture, rare, female }: SampleOptions): FighterLook {
  const f = generateFighter(new Rng(seed), { rare, id: `sample-${seed}` })
  const fighter = {
    ...f,
    cultureName: culture ?? CULTURES[seed % CULTURES.length].name,
    gender: female === undefined ? f.gender : female ? ('她' as const) : ('他' as const),
  }
  return lookOf({
    id: fighter.id,
    portrait: portraitOf(fighter),
    rare: fighter.rare,
    properties: fighter.properties,
    female: fighter.gender === '她',
    cultureName: fighter.cultureName,
  })
}
