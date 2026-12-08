// 经营主界面区域的数据翻译（data/ 里的名称、说明等）。
// 其他区域需要显示这些数据时，调用下面的 arenaText() —— 签名固定，实现归经营主界面区域。
//
// 另有几个结构化文本的小帮手（看台台词、赛后结算明细、报名门槛），
// 它们吃 domain 层给出的 key + params，中文一律原样返回 domain 生成的句子。

import {
  CROWD_MOOD,
  REACTION_LINES,
  TICKET_PRICES,
  type ReactionKind,
  type TicketPriceId,
} from '../../data/audience'
import { SOCIAL_STATUS_TIERS } from '../../data/progression'
import { TOURNAMENTS, type MatchTier } from '../../data/tournaments'
import type { SettlementLine, SettlementLineKey } from '../../domain/progression/rewards'
import type { EligibilityCode, EligibilityReason } from '../../domain/progression/schedule'
import { interpolate, type Params } from '../interpolate'
import type { Locale } from '../locales'

/**
 * - tournament  id = MatchTier；field 'name'（= 'label'）/ 'blurb'
 * - progression id = 社会地位等级（'1'..'10'）或中文称号；field 'name'（= 'title'）
 * - audience    id = 票价 id（'cheap'…，field 'name' / 'desc'）、
 *               看台气氛档位的中文名（'沸腾'…）、或 ReactionKind（'roar'…，反应种类名）
 * - reaction    id = `${kind}.${line}`（CrowdReaction.kind / .line）；返回带 {name} 的台词模板
 * 任何一种查不到时，都会再按 fallback（中文原文）反查一次。
 */
export type ArenaKind = 'tournament' | 'progression' | 'audience' | 'reaction'

type Foreign = Exclude<Locale, 'zh'>

export interface ArenaGlossary {
  tournaments: Record<MatchTier, { name: string; blurb: string }>
  /** 按社会地位等级 1-10 */
  statusTitles: Record<number, string>
  tickets: Record<TicketPriceId, { name: string; desc: string }>
  /** 看台气氛档位，按中文名 */
  moodBands: Record<string, string>
  reactionKinds: Record<ReactionKind, string>
  /** 与 REACTION_LINES 逐条对应；{name} 是斗士名 */
  reactionLines: Record<ReactionKind, readonly string[]>
  /** 台词里没有具体斗士时代替 {name} 的词（中文是「他」） */
  someone: string
  settlement: Record<SettlementLineKey, string>
  eligibility: Record<EligibilityCode, string>
}

export const ARENA_GLOSSARY: Record<Foreign, ArenaGlossary> = {
  en: {
    tournaments: {
      daily: {
        name: 'Street Bout',
        blurb:
          'A bout for the neighbourhood. Nobody stops you from entering, and a win buys you a meal.',
      },
      weekly: {
        name: 'Weekly Games',
        blurb:
          'The big weekend show, the stands packed. You need some connections to get your name on the card.',
      },
      monthly: {
        name: 'Monthly Championship',
        blurb: 'A three-man team knockout. Win it once and the whole city knows your name.',
      },
      invitational: {
        name: 'Intercity Invitational',
        blurb:
          'Five-a-side team battle against rivals from other cities. Being invited is a mark of standing.',
      },
      finale: {
        name: 'Season Finale',
        blurb: 'The last match of the season. The whole city is watching — ready or not.',
      },
    },
    statusTitles: {
      1: 'Nameless Broker',
      2: 'Second-rate Broker',
      3: 'Rising Name',
      4: 'Trade Insider',
      5: 'Renowned Lanista',
      6: 'Star of the Trade',
      7: 'Metropolitan Magnate',
      8: 'Elder of the Arena',
      9: 'Master of an Age',
      10: 'Legend (Remembered Forever)',
    },
    tickets: {
      cheap: { name: 'Plebeian Seats', desc: '5 g · packed shoulder to shoulder, loudest of all' },
      standard: { name: 'Standard Seats', desc: "9 g · the city's time-honoured rate" },
      premium: { name: 'Patrician Seats', desc: '16 g · fewer heads, but every one can pay' },
    },
    moodBands: {
      死寂: 'Dead silent',
      观望: 'Watching',
      起哄: 'Stirring',
      热烈: 'Fired up',
      沸腾: 'Boiling over',
    },
    reactionKinds: {
      roar: 'Roar',
      cheer: 'Cheer',
      gasp: 'Gasp',
      boo: 'Boos',
      chant: 'Chant',
      mercy: 'Mercy call',
      hush: 'Hush',
    },
    reactionLines: {
      roar: [
        'The stands explode — "{name}! {name}!"',
        'A roar pins the whole arena floor: "Again! Again!"',
        'The front rows leap to their feet, wine cups smashed all over the ground.',
        '"Blood! Blood! Blood!" The noise rolls in wave after wave.',
      ],
      cheer: [
        'A cheer ripples through the stands.',
        'Someone whistles: "Beautifully fought!"',
        '"Now that\'s worth the ticket!" A few toss coppers onto the sand.',
        'A row of spectators laughs, slapping the railing.',
      ],
      gasp: [
        'The whole arena draws a sharp breath.',
        'Someone covers their eyes — then peeks through their fingers.',
        'The stands fall silent for half a breath — then erupt.',
        '"Can he still stand?" someone whispers.',
      ],
      boo: [
        'Boos spread from the western stands.',
        '"Fight! Stop dodging!" someone curses.',
        'A few bread crusts sail onto the sand.',
        '"Refund!" someone shouts from the back, until his neighbours pull him down.',
      ],
      chant: [
        'The stands chant as one: "{name}!"',
        'A rhythmic stamping rolls down from the stands.',
        '"IUGULA! IUGULA!" (Kill him!)',
        '"HABET!" (He\'s hit!) The whole arena joins in.',
      ],
      mercy: [
        'Plenty of thumbs turn up — "MITTE!" (Let him go!)',
        'The stands split in two: half cry mercy, half cry death.',
        'A noblewoman waves her handkerchief, asking that he be spared.',
        '"IUGULA!" (Kill him!) The roar drowns out those pleading for mercy.',
      ],
      hush: [
        'Little stirs in the stands; people start chatting.',
        'Someone in the front row yawns.',
        'Scattered applause, quickly gone.',
        'A few spectators get up to buy wine.',
      ],
    },
    someone: 'him',
    settlement: {
      win: '{tier}: victory',
      hostWin: '{tier}: home victory',
      lose: '{tier}: defeat',
      draw: '{tier}: draw',
      surrender: 'Our surrenders ×{n}',
      death: 'Our dead ×{n}',
      hostCost: '{tier}: hosting fee',
      tickets: 'Gate share ({attendance} × {price} g, you keep {share}%)',
      tactic: 'Battle orders ({pct}%)',
    },
    eligibility: {
      played: 'Already fought today',
      hostedToday: 'You have already hosted a show today — the stands fill once a day',
      influence: 'Needs {need} influence (you have {have})',
      prestige: 'Needs {need} prestige (you have {have})',
      socialStatus: 'Needs social rank {need} (you are rank {have})',
      squad: 'Needs {need} {need|fighter|fighters} ({have} available)',
    },
  },
  de: {
    tournaments: {
      daily: {
        name: 'Gassenkampf',
        blurb:
          'Ein Kampf fürs Viertel. Niemand hält dich von der Anmeldung ab, und ein Sieg reicht gerade für eine Mahlzeit.',
      },
      weekly: {
        name: 'Wochenspiele',
        blurb:
          'Die große Wochenendschau, die Ränge voll besetzt. Ohne Beziehungen kommt dein Name nicht auf die Liste.',
      },
      monthly: {
        name: 'Monatsmeisterschaft',
        blurb:
          'Ausscheidungskampf in Dreierteams. Gewinne einmal, und die ganze Stadt kennt deinen Namen.',
      },
      invitational: {
        name: 'Städteturnier',
        blurb:
          'Fünferteams gegen Gegner aus anderen Städten. Schon die Einladung ist eine Auszeichnung.',
      },
      finale: {
        name: 'Saisonfinale',
        blurb:
          'Das letzte Spiel der Saison. Die ganze Stadt sieht zu – ob du bereit bist oder nicht.',
      },
    },
    statusTitles: {
      1: 'Namenloser Vermittler',
      2: 'Zweitklassiger Vermittler',
      3: 'Aufstrebender Name',
      4: 'Branchenkenner',
      5: 'Namhafter Lanista',
      6: 'Star der Branche',
      7: 'Großstadtmagnat',
      8: 'Ältester der Arena',
      9: 'Meister seiner Zeit',
      10: 'Legende (unvergessen)',
    },
    tickets: {
      cheap: { name: 'Plebejerplätze', desc: '5 g · dicht gedrängt, und am lautesten' },
      standard: { name: 'Normalplätze', desc: '9 g · der alte Brauch der Stadt' },
      premium: { name: 'Patrizierplätze', desc: '16 g · wenige Leute, aber jeder kann zahlen' },
    },
    moodBands: {
      死寂: 'Totenstill',
      观望: 'Abwartend',
      起哄: 'Unruhig',
      热烈: 'Begeistert',
      沸腾: 'Tobend',
    },
    reactionKinds: {
      roar: 'Tosen',
      cheer: 'Beifall',
      gasp: 'Aufstöhnen',
      boo: 'Buhrufe',
      chant: 'Sprechchor',
      mercy: 'Gnadenruf',
      hush: 'Stille',
    },
    reactionLines: {
      roar: [
        'Die Ränge explodieren – „{name}! {name}!“',
        'Ein Brüllen legt sich über den ganzen Sand: „Noch einmal!“',
        'Die vorderen Reihen springen auf, Weinbecher zerschellen am Boden.',
        '„Blut! Blut! Blut!“ Welle um Welle brandet der Lärm heran.',
      ],
      cheer: [
        'Beifall geht durch die Ränge.',
        'Jemand pfeift: „Schön gekämpft!“',
        '„Das ist sein Eintrittsgeld wert!“ Ein paar Leute werfen Kupfermünzen in den Sand.',
        'Eine Reihe Zuschauer lacht und schlägt aufs Geländer.',
      ],
      gasp: [
        'Die ganze Arena hält den Atem an.',
        'Jemand hält sich die Augen zu – und späht dann doch durch die Finger.',
        'Einen halben Atemzug lang ist es still – dann bricht es los.',
        '„Kann er noch stehen?“, flüstert jemand.',
      ],
      boo: [
        'Buhrufe breiten sich von der Westtribüne aus.',
        '„Kämpft doch! Was duckt ihr euch weg!“, flucht jemand.',
        'Ein paar Brotkrusten fliegen in den Sand.',
        '„Geld zurück!“, ruft einer von hinten, bis ihn seine Nachbarn niederziehen.',
      ],
      chant: [
        'Die Ränge skandieren wie aus einer Kehle: „{name}!“',
        'Rhythmisches Stampfen rollt von den Rängen herab.',
        '„IUGULA! IUGULA!“ (Töte ihn!)',
        '„HABET!“ (Er ist getroffen!) Die ganze Arena ruft mit.',
      ],
      mercy: [
        'Viele Daumen zeigen nach oben – „MITTE!“ (Lass ihn gehen!)',
        'Die Ränge sind gespalten: Die eine Hälfte ruft Gnade, die andere Tod.',
        'Eine vornehme Dame winkt mit ihrem Tuch – man möge ihn verschonen.',
        '„IUGULA!“ (Töte ihn!) Der Lärm übertönt die Gnadenrufe.',
      ],
      hush: [
        'Auf den Rängen regt sich wenig, man beginnt zu plaudern.',
        'In der ersten Reihe gähnt jemand.',
        'Vereinzelter Applaus, schnell verklungen.',
        'Ein paar Zuschauer stehen auf, um Wein zu holen.',
      ],
    },
    someone: 'ihn',
    settlement: {
      win: '{tier}: Sieg',
      hostWin: '{tier}: Heimsieg',
      lose: '{tier}: Niederlage',
      draw: '{tier}: Unentschieden',
      surrender: 'Eigene Aufgaben ×{n}',
      death: 'Eigene Gefallene ×{n}',
      hostCost: '{tier}: Ausrichtungskosten',
      tickets: 'Ticketanteil ({attendance} × {price} g, davon {share} % für dich)',
      tactic: 'Kampfbefehl ({pct} %)',
    },
    eligibility: {
      played: 'Heute schon ausgetragen',
      hostedToday:
        'Heute schon eine eigene Vorstellung ausgerichtet — die Ränge füllen sich nur einmal am Tag',
      influence: 'Benötigt {need} Einfluss (du hast {have})',
      prestige: 'Benötigt {need} Ansehen (du hast {have})',
      socialStatus: 'Benötigt Stand {need} (du hast Stufe {have})',
      squad: 'Benötigt {need} Kämpfer ({have} verfügbar)',
    },
  },
}

/** 中文模板 —— 与 domain 里拼出来的句子逐字一致（测试会核对） */
export const ZH_ELIGIBILITY: Record<EligibilityCode, string> = {
  played: '今日这场已经打过了',
  hostedToday: '今天已经自办过一场了 —— 看台一天只坐得满一回',
  influence: '影响力需 {need}（现有 {have}）',
  prestige: '声望需 {need}（现有 {have}）',
  socialStatus: '社会地位需 {need} 级（现为 {have} 级）',
  squad: '需派 {need} 人出战（可用 {have} 人）',
}

type Entry = Record<string, string>

function tableFor(g: ArenaGlossary, kind: ArenaKind): Record<string, Entry> {
  switch (kind) {
    case 'tournament': {
      const out: Record<string, Entry> = {}
      for (const [tier, e] of Object.entries(g.tournaments)) {
        out[tier] = { name: e.name, label: e.name, blurb: e.blurb }
      }
      return out
    }
    case 'progression': {
      const out: Record<string, Entry> = {}
      for (const t of SOCIAL_STATUS_TIERS) {
        const title = g.statusTitles[t.level]
        out[String(t.level)] = { name: title, title }
        out[t.title] = { name: title, title }
      }
      return out
    }
    case 'audience': {
      const out: Record<string, Entry> = {}
      for (const [id, e] of Object.entries(g.tickets)) out[id] = { ...e }
      for (const [zh, name] of Object.entries(g.moodBands)) out[zh] = { name, label: name }
      for (const [kind, name] of Object.entries(g.reactionKinds)) out[kind] = { name }
      return out
    }
    case 'reaction': {
      const out: Record<string, Entry> = {}
      for (const [kind, lines] of Object.entries(g.reactionLines)) {
        lines.forEach((text, i) => (out[`${kind}.${i}`] = { name: text, text }))
      }
      return out
    }
  }
}

/** 中文原文 → 译文。arenaText 按 id 查不到时的第二道查法。 */
function reverseFor(g: ArenaGlossary): Map<string, string> {
  const m = new Map<string, string>()
  for (const t of Object.values(TOURNAMENTS)) {
    m.set(t.label, g.tournaments[t.tier].name)
    m.set(t.blurb, g.tournaments[t.tier].blurb)
  }
  for (const t of SOCIAL_STATUS_TIERS) m.set(t.title, g.statusTitles[t.level])
  for (const t of TICKET_PRICES) {
    m.set(t.name, g.tickets[t.id].name)
    m.set(t.desc, g.tickets[t.id].desc)
  }
  for (const b of CROWD_MOOD.BANDS) m.set(b.label, g.moodBands[b.label] ?? b.label)
  for (const [kind, lines] of Object.entries(REACTION_LINES) as [ReactionKind, string[]][]) {
    lines.forEach((zh, i) => m.set(zh, g.reactionLines[kind][i] ?? zh))
  }
  return m
}

const CACHE = new Map<string, Record<string, Entry>>()
const REVERSE = new Map<Foreign, Map<string, string>>()

/**
 * 翻译一条经营主界面数据。id 是 data/ 里的键（英文 key 或中文名，视表而定），
 * field 是要翻译的字段（默认 'name'）。没有译文时返回 fallback（即中文原文）。
 */
export function arenaText(
  locale: Locale,
  kind: ArenaKind,
  id: string,
  fallback: string,
  field = 'name',
): string {
  if (locale === 'zh') return fallback
  const g = ARENA_GLOSSARY[locale]
  const cacheKey = `${locale}:${kind}`
  let table = CACHE.get(cacheKey)
  if (!table) {
    table = tableFor(g, kind)
    CACHE.set(cacheKey, table)
  }
  const hit = table[id]?.[field]
  if (hit !== undefined) return hit
  let rev = REVERSE.get(locale)
  if (!rev) {
    rev = reverseFor(g)
    REVERSE.set(locale, rev)
  }
  return rev.get(fallback) ?? fallback
}

/** 赛事档次的显示名 */
export function tierName(locale: Locale, tier: MatchTier): string {
  return arenaText(locale, 'tournament', tier, TOURNAMENTS[tier].label)
}

/** 社会地位称号 */
export function statusTitle(locale: Locale, level: number, fallback: string): string {
  return arenaText(locale, 'progression', String(level), fallback)
}

/**
 * 看台台词。r 是 domain/audience/crowd.ts 的 CrowdReaction；
 * nameOf 把 fighterId 变成显示名（通常是 i18n.givenName(fighter.name)）。
 */
export function crowdLineText(
  locale: Locale,
  r: { kind: ReactionKind; text: string; line?: number; fighterId?: string },
  nameOf: (fighterId: string) => string,
): string {
  if (locale === 'zh' || r.line === undefined) return r.text
  const g = ARENA_GLOSSARY[locale]
  const tpl = g.reactionLines[r.kind]?.[r.line]
  if (!tpl) return r.text
  return interpolate(tpl, { name: r.fighterId ? nameOf(r.fighterId) : g.someone })
}

/** 赛后结算明细的一行（BattleSettlement.lines[i]） */
export function settlementLineText(locale: Locale, line: SettlementLine): string {
  if (locale === 'zh' || !line.key) return line.label
  const params: Params = { ...line.params }
  if (typeof params.tier === 'string') params.tier = tierName(locale, params.tier as MatchTier)
  return interpolate(ARENA_GLOSSARY[locale].settlement[line.key], params)
}

/** 报名门槛的一条原因（MatchEligibility.details[i]） */
export function eligibilityText(locale: Locale, d: EligibilityReason): string {
  const tpl = locale === 'zh' ? ZH_ELIGIBILITY[d.code] : ARENA_GLOSSARY[locale].eligibility[d.code]
  return interpolate(tpl, { need: d.need ?? '', have: d.have ?? '' })
}
