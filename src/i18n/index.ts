// 多语言入口。纯 TS，无 React —— 组件通过 hooks/useI18n 拿到当前语言的 Translator。
//
// 两类文本：
//   1. 界面文案（messages/）—— 按 key 取，t('home.title')
//   2. 游戏数据（glossary/）—— data/ 里的中文名同时是 ID，显示时按当前语言翻译；
//      中文直接返回原文，其他语言缺条目时也回落到中文。

import { CULTURES } from '../data/cultures'
import type { RareType } from '../data/rares'
import { PROPERTY_NAMES } from '../data/properties'
import { PROFICIENCY_NAMES } from '../data/proficiencies'
import type { SkillTiming } from '../data/skills'
import { nicknameOf, nicknameParts } from '../domain/fighter/nickname'
import type { BattleEvent } from '../models/Battle'
import type { Fighter, FighterStatus, Gender } from '../models/Fighter'
import type { Glossary } from './glossary/types'
import { deGlossary } from './glossary/de'
import { enGlossary } from './glossary/en'
import { reasoningText, skillDesc, skillName, skillText } from './glossary/battle'
import { interpolate, type Params } from './interpolate'
import type { Locale } from './locales'
import { MESSAGES, type MessageKey, type Messages } from './messages'

export * from './locales'
export { interpolate, type Params } from './interpolate'
export type { MessageKey, Messages } from './messages'
export { MESSAGES }

/** zh 为 null：中文名本身就是显示文本 */
export const GLOSSARIES: Record<Locale, Glossary | null> = {
  zh: null,
  en: enGlossary,
  de: deGlossary,
}

const CULTURE_FLAVORS = new Map(CULTURES.map((c) => [c.name, c.flavor]))

function lookup(messages: Messages, key: string): string {
  let node: unknown = messages
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object') return key
    node = (node as Record<string, unknown>)[part]
  }
  return typeof node === 'string' ? node : key
}

type SkillTriggerEvent = Extract<BattleEvent, { type: 'skill-trigger' }>

export interface Translator {
  locale: Locale
  t(key: MessageKey, params?: Params): string

  // ---- 游戏数据 ----
  culture(name: string): string
  cultureFlavor(name: string): string
  skill(name: string): string
  skillDesc(name: string): string
  /** skill-trigger 事件的日志文本。nameOf 把 fighter id 解析成显示名 */
  skillText(e: SkillTriggerEvent, nameOf: (id: string) => string): string
  weapon(name: string): string
  rare(type: RareType | string): string
  property(i: number): string
  /** 窄位置用的缩写（中文取首字） */
  propertyShort(i: number): string
  proficiency(i: number): string
  talent(name: string): string
  timing(t: SkillTiming): string
  timingShort(t: SkillTiming): string
  gender(g: Gender): string
  status(s: FighterStatus): string
  profession(f: Fighter): string
  /** RuleBased 的固定短句会被翻译；LLM 生成的自由文本原样返回 */
  reasoning(text: string): string
  givenName(name: string): string
  familyName(name: string): string
  /** 「马库斯·磐石」/ "Marcus Stone" */
  fullName(f: Pick<Fighter, 'name' | 'familyName'>): string
  /** 绰号本身（不带引号）：「沉默的磐石」→ "Silent Rock" / "Stummer Fels" */
  nickname(f: Fighter): string
  /** 带引号的绰号：「沉默的磐石」/ “Silent Rock” / „Stummer Fels“ */
  nicknameQuoted(f: Fighter): string
  /** 绰号 + 全名，正式场合用（讣告、结算）。zh 与 domain 的 fullTitle() 逐字一致 */
  fullTitle(f: Fighter): string
  story(f: Fighter): string
}

export function createTranslator(locale: Locale): Translator {
  const messages = MESSAGES[locale]
  const g = GLOSSARIES[locale]

  const t = (key: MessageKey, params?: Params) => interpolate(lookup(messages, key), params)

  const weapon = (name: string) => g?.weapons[name] ?? name
  const givenName = (name: string) => g?.names[name] ?? name
  const familyName = (name: string) => g?.familyNames[name] ?? name
  const fullName = (f: Pick<Fighter, 'name' | 'familyName'>) =>
    t('fighter.fullName', { given: givenName(f.name), family: familyName(f.familyName) })

  const nickname = (f: Fighter) => {
    const zh = nicknameOf(f)
    if (!g) return zh
    const parts = nicknameParts(zh)
    const noun = parts && g.epithetNouns[parts.noun]
    const mod = parts && g.epithetModifiers[parts.modifier]
    // 拆不开或缺译文 —— 原样显示中文，总比显示错的强
    if (!noun || !mod) return zh
    const e = noun.genus ? (g.epithetEndings?.[noun.genus] ?? '') : ''
    return interpolate(mod, { noun: noun.word, e })
  }
  const nicknameQuoted = (f: Fighter) => t('fighter.nickname', { nick: nickname(f) })

  const pronounParams = (gender: Gender): Params => {
    if (!g) return { He: gender }
    const idx = gender === '她' ? 1 : 0
    const out: Params = {}
    for (const [k, forms] of Object.entries(g.pronouns)) out[k] = forms[idx]
    return out
  }

  const profession = (f: Fighter) => {
    const p = g?.professions[f.profession.name]
    if (!p) return f.profession.name
    return f.gender === '她' && p.nameF ? p.nameF : p.name
  }

  const talent = (name: string) => g?.talents[name] ?? name

  return {
    locale,
    t,

    culture: (name) => g?.cultures[name]?.name ?? name,
    cultureFlavor: (name) => g?.cultures[name]?.flavor ?? CULTURE_FLAVORS.get(name) ?? '',
    // 技能 / reasoning 的翻译归战斗区域管（glossary/battle.ts）
    skill: (name) => skillName(locale, name),
    skillDesc: (name) => skillDesc(locale, name),
    skillText: (e, nameOf) => skillText(locale, e, nameOf, weapon),
    weapon,
    rare: (type) => g?.rares[type as RareType] ?? type,
    property: (i) => g?.properties[i] ?? PROPERTY_NAMES[i],
    propertyShort: (i) => g?.propertiesShort[i] ?? PROPERTY_NAMES[i][0],
    proficiency: (i) => g?.proficiencies[i] ?? PROFICIENCY_NAMES[i],
    talent,
    timing: (tm) => messages.timing[tm],
    timingShort: (tm) => messages.timingShort[tm],
    gender: (gd) => (gd === '她' ? messages.fighter.female : messages.fighter.male),
    status: (s) => messages.fighter.status[s],
    profession,
    reasoning: (text) => reasoningText(locale, text),
    givenName,
    familyName,
    fullName,
    nickname,
    nicknameQuoted,
    fullTitle: (f) => t('fighter.fullTitle', { nick: nicknameQuoted(f), name: fullName(f) }),

    story(f) {
      const pron = pronounParams(f.gender)
      const frag = (
        table: Record<string, string> | undefined,
        ref: { name: string; describe: string },
      ) => interpolate(table?.[ref.name] ?? ref.describe, pron)
      const prof = profession(f)
      const params: Params = {
        ...pron,
        talents: f.talents.map(talent).join(messages.story.talentSep),
        culture: g?.cultures[f.cultureName]?.name ?? f.cultureName,
        from: g?.cultures[f.cultureName]?.from ?? f.cultureName,
        profession: prof,
        aProfession: `${/^[aeiou]/i.test(prof) ? 'an' : 'a'} ${prof}`,
        professionDesc: interpolate(
          g?.professions[f.profession.name]?.desc ?? f.profession.describe,
          pron,
        ),
        childHood: frag(g?.childHoods, f.childHood),
        adultHood: frag(g?.adultHoods, f.adultHood),
        reason: frag(g?.reasons, f.reason),
        chase: frag(g?.chases, f.chase),
      }
      return `${interpolate(messages.story.line1, params)}\n${interpolate(messages.story.line2, params)}`
    },
  }
}
