// 战斗相关的数据翻译：技能（名称 / 说明 / 日志模板）、规则型 reasoning 短句。
// key 为 data/ 或 domain/ 中的中文原文。

import { RULE_INTENT_PHRASES, type RuleIntentKey } from '../../data/combatNarration'
import { getSkill } from '../../data/skills'
import type { BattleEvent } from '../../models/Battle'
import { interpolate, type Params } from '../interpolate'
import type { Locale } from '../locales'

export interface SkillGloss {
  name: string
  desc: string
  /** 战斗日志模板：{a} 攻方 / {d} 守方 / {s} 持有者 / {n} 数值 / {w} 武器 */
  text: string
  /** 同一技能的其他文案变体，key 对应 SkillTextParams.v */
  variants?: Record<string, string>
}

export interface BattleGlossary {
  skills: Record<string, SkillGloss>
  /** RuleBased / 引擎写死的 reasoning 短句 */
  reasoning: Record<string, string>
}

/** 规则型心声（data/combatNarration.ts RULE_INTENT_PHRASES）的译文，条数与中文一一对应 */
type IntentTable = { [K in RuleIntentKey]: readonly string[] }

const INTENT_EN: IntentTable = {
  attack: [
    'Close in.',
    'Now.',
    'No room to breathe.',
    'That opening will do.',
    'Half a step more.',
    'Keep the pressure on.',
  ],
  approach: ['Advance.', 'Not close enough yet.', 'Push forward.', 'Close the gap.'],
  intoRange: ['Get into range.', 'One more step and I can reach.', 'Hold this spot.'],
  kite: [
    'Open the distance.',
    'Can’t let them close in.',
    'Fight while falling back.',
    'Keep this distance.',
  ],
  retreat: ['Step back and reset.', 'Bad range for me — pull back.'],
  rest: ['Catch my breath.', 'Winded — ease off a moment.', 'Steady the breathing.'],
  idle: ['The sand is still quiet.', 'Let them move first.'],
  stuck: ['Boxed in — wait it out.', 'No way through. Wait.'],
  hold: [
    'Stand firm — let them come to me.',
    'No rush. Let them strike first.',
    'Hold this ground.',
  ],
  getup: ['Up.', 'Push off the sand and rise.'],
  rebalance: ['Find my footing.', 'Get my balance back.'],
  switchRange: ['Change weapons for this range.', 'Wrong weapon for this. Switch.'],
  switchDry: ['Bow spent — blade out.', 'Out of arrows. Draw steel.'],
  surrender: ['I can’t hold on…', 'Enough — I yield.', 'Hands up. No more.'],
}

const INTENT_DE: IntentTable = {
  attack: [
    'Nachsetzen.',
    'Jetzt.',
    'Keine Atempause.',
    'Die Lücke reicht.',
    'Noch einen halben Schritt.',
    'Druck halten.',
  ],
  approach: ['Vorrücken.', 'Noch nicht nah genug.', 'Nach vorn drängen.', 'Abstand verkürzen.'],
  intoRange: [
    'Rein in die Reichweite.',
    'Ein Schritt noch, dann reicht es.',
    'Diese Stellung halten.',
  ],
  kite: [
    'Abstand gewinnen.',
    'Nicht herankommen lassen.',
    'Im Rückzug kämpfen.',
    'Diesen Abstand halten.',
  ],
  retreat: ['Zurücktreten, neu ansetzen.', 'Schlechte Distanz – zurück.'],
  rest: ['Kurz durchatmen.', 'Die Luft wird knapp – kurz verschnaufen.', 'Den Atem beruhigen.'],
  idle: ['Noch ist es still im Sand.', 'Abwarten, wer sich zuerst rührt.'],
  stuck: ['Eingekeilt – erst mal abwarten.', 'Kein Durchkommen. Warten.'],
  hold: [
    'Stehen bleiben – soll er doch kommen.',
    'Keine Eile. Er soll zuerst zuschlagen.',
    'Diesen Platz halten.',
  ],
  getup: ['Hoch.', 'Vom Sand hochstemmen.'],
  rebalance: ['Wieder Stand finden.', 'Das Gleichgewicht zurückholen.'],
  switchRange: ['Waffe wechseln für diese Distanz.', 'Falsche Waffe dafür. Wechseln.'],
  switchDry: ['Köcher leer – Klinge raus.', 'Keine Pfeile mehr. Blank ziehen.'],
  surrender: ['Ich halte nicht mehr durch …', 'Genug – ich gebe auf.', 'Hände hoch. Nicht mehr.'],
}

/** 中文心声 → 译文，按下标对齐 */
function intentPairs(table: IntentTable): Record<string, string> {
  const out: Record<string, string> = {}
  for (const key of Object.keys(RULE_INTENT_PHRASES) as RuleIntentKey[]) {
    RULE_INTENT_PHRASES[key].forEach((zh, i) => {
      out[zh] = table[key][i]
    })
  }
  return out
}

export const INTENT_TRANSLATIONS: Record<Exclude<Locale, 'zh'>, IntentTable> = {
  en: INTENT_EN,
  de: INTENT_DE,
}

export const BATTLE_GLOSSARY: Record<Exclude<Locale, 'zh'>, BattleGlossary> = {
  en: {
    skills: {
      沉重打击: {
        name: 'Heavy Blow',
        desc: 'A crushing blow that knocks the foe down.',
        text: '{d} is knocked to the ground.',
      },
      擒抱: {
        name: 'Grapple',
        desc: 'Lunges in and pins the foe to the ground.',
        text: '{a} pins {d} to the ground.',
      },
      快速拳击: {
        name: 'Quick Jab',
        desc: 'A sudden jab to the side of the head.',
        text: '{a}’s sucker punch leaves {d} staggering (−{n} HP).',
      },
      碎盾攻击: {
        name: 'Shield Breaker',
        desc: 'Smashes cracks into the shield.',
        text: 'The shield cracks — {a}’s next blow will be unstoppable.',
      },
      致命攻击: {
        name: 'Lethal Strike',
        desc: 'A lethal strike!',
        text: 'A lethal strike! {d} loses another {n} HP.',
      },
      幽灵连击: {
        name: 'Phantom Combo',
        desc: 'The combo enters the phantom realm.',
        text: 'The combo enters the phantom realm — {a}’s next blow deals double.',
      },
      恩赐解脱: {
        name: 'Mercy Stroke',
        desc: 'You are free of your suffering.',
        text: '“You are free of your suffering.”',
      },
      力大无穷: {
        name: 'Boundless Might',
        desc: 'Mountain-shaking strength leaves the foe breathless.',
        text: '{d} is left gasping for breath.',
      },
      连击: {
        name: 'Follow-up',
        desc: 'A second blow right on the heels of the first.',
        text: '{a} strikes again!',
      },
      眩晕重击: {
        name: 'Stunning Blow',
        desc: 'A heavy blow that leaves the foe dazed.',
        text: '{d} is dazed; all attributes drop.',
      },
      缴械: {
        name: 'Disarm',
        desc: 'Knocks the foe’s weapon to the ground.',
        text: '{d}’s weapon goes flying — {d} makes do with the {w}.',
        variants: {
          bare: '{d}’s weapon goes flying; both hands are empty.',
        },
      },
      脱手: {
        name: 'Weapon Lost',
        desc: 'The weapon slips from the fighter’s grasp.',
        text: 'Both hands on the foe, {s} lets the weapon fall.',
        variants: {
          grapple: 'Both hands on the foe, {s} lets the weapon fall.',
          bare: '{s} is down to bare fists.',
        },
      },
      灵活脚步: {
        name: 'Nimble Feet',
        desc: 'Moves and strikes in the same turn.',
        text: '{s} keeps distance with nimble footwork.',
        variants: {
          strike: '{s} never breaks stride and strikes on the move.',
          away: '{s} lands the blow and is already stepping clear.',
        },
      },
      跳跃攻击: {
        name: 'Leap Attack',
        desc: 'A leaping lunge.',
        text: '{s} leaps forward!',
      },
      偏斜: {
        name: 'Deflect',
        desc: 'Deflects the foe’s attack.',
        text: '{a}’s attack is deflected — off-balance next turn.',
      },
      迅捷: {
        name: 'Swift',
        desc: 'Swift as the wind.',
        text: '{s} {s|move|moves} like the wind.',
      },
      快速回避: {
        name: 'Quick Evasion',
        desc: 'Rapid evasion.',
        text: '{s}’s footwork flows without pause.',
      },
      灵活反击: {
        name: 'Riposte',
        desc: 'Strikes back right after a dodge.',
        text: '{d} dodges and strikes back!',
      },
      致残攻击: {
        name: 'Crippling Strike',
        desc: 'A blow that hobbles the foe’s legs.',
        text: '{d}’s legs grow sluggish.',
      },
      格挡反击: {
        name: 'Block Counter',
        desc: 'Counters after a successful block!',
        text: '{d} counters off the block!',
      },
      力竭一击: {
        name: 'Last-Gasp Strike',
        desc: 'Blocked? Throws everything into one more try.',
        text: 'Teeth gritted, {a} lunges in again.',
      },
      绝境之虎: {
        name: 'Cornered Tiger',
        desc: 'A cornered beast — strength erupts!',
        text: 'Cornered, {s} erupts with strength!',
      },
      嗜血渴望: {
        name: 'Bloodlust',
        desc: 'Bloodthirst.',
        text: 'Blood loss only makes {s} fiercer (+{n} to all attributes).',
      },
      震慑: {
        name: 'Intimidate',
        desc: 'Overawes the whole arena.',
        text: '{s} roars and the whole arena trembles.',
        variants: {
          cowed: '{d} wilts under the pressure; all attributes slip.',
        },
      },
      全能之神: {
        name: 'Omnipotent',
        desc: 'Favored by the gods.',
        text: 'The gods smile — {s} surges in every attribute!',
      },
      毁灭化身: {
        name: 'Avatar of Ruin',
        desc: 'Drains the foe’s blood.',
        text: '{a} drinks blood and flies into a frenzy.',
      },
    },
    reasoning: {
      起身: 'Get up',
      稳住身形: 'Steady myself',
      '体力不济，先喘口气': 'Out of breath — rest first',
      '我撑不住了……': 'I can’t hold on…',
      战场寂静: 'The arena falls silent',
      换手以应对当前距离: 'Switch weapons for this range',
      弓尽刀出: 'Arrows spent — blade out',
      拉开距离重新举招: 'Back off and reset',
      风筝拉距: 'Kite and keep my distance',
      '出招！': 'Strike!',
      抢入射程: 'Rush into range',
      推进: 'Advance',
      '动弹不得，暂歇': 'Boxed in — wait',
      挣扎着起身: 'Struggling to my feet',
      挣扎起身: 'Struggling to my feet',
      气力不济: 'Out of strength',
      ...intentPairs(INTENT_EN),
    },
  },
  de: {
    skills: {
      沉重打击: {
        name: 'Wuchtschlag',
        desc: 'Ein wuchtiger Schlag, der den Gegner zu Boden wirft.',
        text: '{d} wird zu Boden geschlagen.',
      },
      擒抱: {
        name: 'Umklammern',
        desc: 'Stürzt sich auf den Gegner und drückt ihn zu Boden.',
        text: '{a} ringt {d} zu Boden.',
      },
      快速拳击: {
        name: 'Schneller Hieb',
        desc: 'Ein plötzlicher Hieb an die Schläfe.',
        text: 'Ein Konterhieb von {a} bringt {d} ins Taumeln (−{n} HP).',
      },
      碎盾攻击: {
        name: 'Schildbrecher',
        desc: 'Schlägt Risse in den Schild.',
        text: 'Der Schild bekommt Risse — der nächste Schlag von {a} wird unaufhaltsam.',
      },
      致命攻击: {
        name: 'Todesstoß',
        desc: 'Ein tödlicher Schlag!',
        text: 'Ein tödlicher Schlag! {d} verliert weitere {n} HP.',
      },
      幽灵连击: {
        name: 'Geisterkombo',
        desc: 'Die Kombo erreicht das Geisterreich.',
        text: 'Die Kombo erreicht das Geisterreich — der nächste Schlag von {a} zählt doppelt.',
      },
      恩赐解脱: {
        name: 'Gnadenstoß',
        desc: 'Du bist von deinem Leid erlöst.',
        text: '„Du bist von deinem Leid erlöst.“',
      },
      力大无穷: {
        name: 'Bärenkraft',
        desc: 'Bergversetzende Kraft raubt dem Gegner den Atem.',
        text: '{d} ringt nach Luft.',
      },
      连击: {
        name: 'Nachsetzen',
        desc: 'Ein zweiter Schlag direkt hinterher.',
        text: '{a} schlägt erneut zu!',
      },
      眩晕重击: {
        name: 'Betäubungsschlag',
        desc: 'Ein schwerer Schlag, der den Gegner benommen macht.',
        text: '{d} ist benommen; alle Attribute sinken.',
      },
      缴械: {
        name: 'Entwaffnen',
        desc: 'Schlägt dem Gegner die Waffe aus der Hand.',
        text: 'Die Waffe von {d} fliegt davon – Ersatz: {w}.',
        variants: {
          bare: 'Die Waffe von {d} fliegt davon; die Hände sind leer.',
        },
      },
      脱手: {
        name: 'Waffe verloren',
        desc: 'Die Waffe entgleitet der Hand.',
        text: 'Beide Hände am Gegner – {s} lässt die Waffe fallen.',
        variants: {
          grapple: 'Beide Hände am Gegner – {s} lässt die Waffe fallen.',
          bare: '{s} hat nur noch die Fäuste.',
        },
      },
      灵活脚步: {
        name: 'Leichtfüßig',
        desc: 'Bewegt sich und schlägt in derselben Runde zu.',
        text: '{s} hält mit leichtfüßigen Schritten Abstand.',
        variants: {
          strike: '{s} bleibt in Bewegung und schlägt im Vorbeigehen zu.',
          away: '{s} trifft und ist schon wieder auf Abstand.',
        },
      },
      跳跃攻击: {
        name: 'Sprungangriff',
        desc: 'Ein Angriff aus dem Sprung.',
        text: '{s} springt nach vorn!',
      },
      偏斜: {
        name: 'Ablenken',
        desc: 'Lenkt den Angriff des Gegners ab.',
        text: 'Der Angriff von {a} wird abgelenkt — im nächsten Zug aus dem Gleichgewicht.',
      },
      迅捷: {
        name: 'Flink',
        desc: 'Schnell wie der Wind.',
        text: '{s} bewegt sich wie der Wind.',
      },
      快速回避: {
        name: 'Blitzausweichen',
        desc: 'Blitzschnelles Ausweichen.',
        text: 'Die Beinarbeit von {s} fließt ohne Unterlass.',
      },
      灵活反击: {
        name: 'Riposte',
        desc: 'Schlägt direkt nach dem Ausweichen zurück.',
        text: '{d} weicht aus und schlägt zurück!',
      },
      致残攻击: {
        name: 'Lähmender Schlag',
        desc: 'Ein Schlag, der den Gegner an den Beinen lähmt.',
        text: 'Die Beine von {d} werden schwer.',
      },
      格挡反击: {
        name: 'Konter',
        desc: 'Kontert nach erfolgreicher Abwehr!',
        text: '{d} kontert aus der Abwehr heraus!',
      },
      力竭一击: {
        name: 'Letzte Kraft',
        desc: 'Abgewehrt? Dann eben mit letzter Kraft noch einmal.',
        text: '{a} beißt die Zähne zusammen und setzt erneut nach.',
      },
      绝境之虎: {
        name: 'Tiger in der Enge',
        desc: 'Ein in die Enge getriebenes Tier — die Kraft bricht hervor!',
        text: 'In die Enge getrieben, explodiert {s} vor Kraft!',
      },
      嗜血渴望: {
        name: 'Blutrausch',
        desc: 'Blutdurst.',
        text: 'Blutverlust macht {s} nur wilder (+{n} auf alle Attribute).',
      },
      震慑: {
        name: 'Einschüchtern',
        desc: 'Schüchtert die ganze Arena ein.',
        text: '{s} brüllt, und die ganze Arena erbebt.',
        variants: {
          cowed: '{d} knickt unter dem Druck ein; alle Attribute sinken.',
        },
      },
      全能之神: {
        name: 'Allmacht',
        desc: 'Von den Göttern begünstigt.',
        text: 'Die Götter lächeln — {s} steigert sich in allen Attributen!',
      },
      毁灭化身: {
        name: 'Avatar des Verderbens',
        desc: 'Saugt dem Gegner das Blut aus.',
        text: '{a} trinkt Blut und verfällt in Raserei.',
      },
    },
    reasoning: {
      起身: 'Aufstehen',
      稳住身形: 'Wieder Halt finden',
      '体力不济，先喘口气': 'Außer Atem — erst durchatmen',
      '我撑不住了……': 'Ich halte nicht mehr durch …',
      战场寂静: 'Die Arena verstummt',
      换手以应对当前距离: 'Waffe wechseln für diese Distanz',
      弓尽刀出: 'Pfeile verbraucht — Klinge raus',
      拉开距离重新举招: 'Abstand gewinnen, neu ansetzen',
      风筝拉距: 'Auf Abstand halten',
      '出招！': 'Zuschlagen!',
      抢入射程: 'In Reichweite stürmen',
      推进: 'Vorrücken',
      '动弹不得，暂歇': 'Eingekeilt — abwarten',
      挣扎着起身: 'Mühsam aufrappeln',
      挣扎起身: 'Mühsam aufrappeln',
      气力不济: 'Keine Kraft mehr',
      ...intentPairs(INTENT_DE),
    },
  },
}

type SkillTriggerEvent = Extract<BattleEvent, { type: 'skill-trigger' }>

const glossOf = (locale: Locale) => (locale === 'zh' ? null : BATTLE_GLOSSARY[locale])

export function skillName(locale: Locale, name: string): string {
  return glossOf(locale)?.skills[name]?.name ?? name
}

export function skillDesc(locale: Locale, name: string): string {
  const g = glossOf(locale)?.skills[name]
  if (g) return g.desc
  try {
    return getSkill(name).description
  } catch {
    return ''
  }
}

/** skill-trigger 事件的日志文本。nameOf 把 fighter id 解析成显示名，weapon 翻译武器名 */
export function skillText(
  locale: Locale,
  e: SkillTriggerEvent,
  nameOf: (id: string) => string,
  weapon: (name: string) => string,
): string {
  const bg = glossOf(locale)
  if (!bg) return e.text
  const entry = bg.skills[e.skillName]
  // 旧回放没有 params / 未知技能 —— 退回技能说明或技能名，避免显示中文
  if (!entry) return skillName(locale, e.skillName)
  if (!e.params) return entry.desc
  const p = e.params
  const template = (p.v && entry.variants?.[p.v]) || entry.text
  const params: Params = {}
  if (p.a) params.a = nameOf(p.a)
  if (p.d) params.d = nameOf(p.d)
  if (p.s) params.s = nameOf(p.s)
  if (p.n !== undefined) params.n = p.n
  if (p.w) params.w = weapon(p.w)
  return interpolate(template, params)
}

/** RuleBased 的固定短句会被翻译；LLM 生成的自由文本原样返回 */
export function reasoningText(locale: Locale, text: string): string {
  return glossOf(locale)?.reasoning[text] ?? text
}
