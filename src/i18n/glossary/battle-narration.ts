// 战斗纪事的外语词典。与 data/combatNarration.ts 的中文模板表同形、**条数一一对应** ——
// narrate 按事件下标哈希挑模板，下标相同，挑出来的就是同一句话的译文。
//
// 占位符：{name} 当事人 / {a} 攻方 / {d} 守方 / {part} 部位 / {weapon} 武器 / {strike} {wound} 拼句用。
// 德语部位写成带介词的方位短语（am Handgelenk / zwischen den Rippen），
// 这样动作句里不用再管冠词和格。

import type { NarrationLines, NarrationPhrases } from '../../data/combatNarration'
import type { NarrationBook } from '../../domain/combat/narrate'
import type { Locale } from '../locales'
import { reasoningText, skillName, skillText } from './battle'
import { deGlossary } from './de'
import { enGlossary } from './en'

type Foreign = Exclude<Locale, 'zh'>

export const NARRATION_PHRASES: Record<Foreign, NarrationPhrases> = {
  en: {
    bodyParts: {
      graze: ['wrist', 'forearm', 'shin', 'brow', 'shoulder', 'back of the hand'],
      bleed: ['shoulder', 'outer thigh', 'forearm', 'ribs', 'brow', 'wrist'],
      heavy: ['ribs', 'flank', 'back', 'upper thigh', 'collarbone', 'kidney', 'shoulder blade'],
      savage: ['ribs', 'neck', 'face', 'flank', 'collarbone', 'chest'],
    },
    strikes: {
      BareHand: [
        'drives a straight punch into {d}’s {part}',
        'throws an elbow into {d}’s {part}',
        'steps in close and hammers a fist into {d}’s {part}',
        'finds an opening and hooks {d} on the {part}',
      ],
      Single: [
        'flicks the short sword up and opens {d}’s {part}',
        'turns the wrist and drives the point at {d}’s {part}',
        'sweeps the blade across {d}’s {part}',
        'closes in and sinks the short sword into {d}’s {part}',
      ],
      Double: [
        'swings the greatsword in a full arc and hacks into {d}’s {part}',
        'drops a shoulder and brings the blade down on {d}’s {part}',
        'bears the greatsword down from above onto {d}’s {part}',
        'whips a wide sweep that slaps the flat across {d}’s {part}',
      ],
      Shield: [
        'cracks the shield rim against {d}’s {part}',
        'slams the whole shield into {d}’s {part}',
        'drives the shield’s corner at {d}’s {part}',
        'shoves the shield flat into {d}’s {part}',
      ],
      Long: [
        'thrusts the spear point into {d}’s {part}',
        'swings the shaft and lashes {d}’s {part}',
        'drops the spear low and runs {d} through the {part}',
        'twirls the spearhead and flicks it at {d}’s {part}',
      ],
      Spire: [
        'lets the javelin fly; it pins {d}’s {part}',
        'hurls a javelin that whistles into {d}’s {part}',
        'looses a short spear that punches into {d}’s {part}',
      ],
      Arrow: [
        'looses an arrow that splits the air and lodges in {d}’s {part}',
        'puts an arrow clean through {d}’s {part}',
        'lets the bowstring thrum; the arrowhead sinks into {d}’s {part}',
        'sends a stray shaft biting into {d}’s {part}',
      ],
    },
    wounds: {
      graze: [
        'barely a scratch.',
        'a white welt, nothing behind it.',
        'the armor swallows the blow.',
        'a glancing touch, no harm done.',
      ],
      bleed: [
        'blood seeps.',
        'beads of blood well up.',
        'the skin splits in a thin line.',
        'a cut, and blood runs down.',
      ],
      heavy: [
        'blood wells out.',
        'a dull thud, and {d} sways.',
        'the blow bites deep.',
        '{d} is knocked half a step askew.',
      ],
      savage: [
        'blood spatters the sand.',
        'bone cracks.',
        '{d} is painted red down one side.',
        'a choked grunt; {d} nearly folds.',
      ],
    },
    nearDeath: [
      'Leaning on the weapon, {name} barely stays off the knees.',
      '{name}’s breathing is ragged; the grip is slipping.',
      '{name}’s eyes begin to lose focus.',
      'The stands go quiet — everyone can see {name} won’t last many more exchanges.',
    ],
    miss: [
      '{a} swings at air and kicks up a spray of sand.',
      '{a} strikes wide, grazing only {d}’s shadow.',
      '{a} rushes the blow and finds nothing.',
      '{a} overcommits; the weapon thuds into the sand.',
    ],
    dodge: [
      '{d} turns aside; the edge brushes cloth and nothing more.',
      '{d} leans back half an inch — just enough.',
      '{d} shifts the feet and is simply no longer there.',
      '{d} drops a shoulder and lets the blow fall on nothing.',
    ],
    block: [
      '{d} meets it shield-first; a dull boom, and the force dies in the wood.',
      '{d} angles the shield — sparks fly.',
      '{d} drops the shield an inch and takes the blow square.',
    ],
    parry: [
      '{d} brings the {w} across — steel on steel, sparks leap.',
      '{d} meets it with the {w}; a ringing clang and the blow is turned.',
      '{d} slides the {w} along the stroke and sends it wide.',
    ],
    noLos: [
      'Something stands in the way; the shot goes wide.',
      'The line of sight is cut — the arrow vanishes.',
    ],
    outOfRange: [
      '{a} leans in to reach — wrong distance; the blow is held back.',
      '{a} raises the weapon, then lowers it: {d} is still out of reach.',
    ],
    state: {
      stun: ['{name} is smashed to the ground.', '{name} staggers and sits down hard.'],
      unstun: [
        '{name} pushes off the sand and climbs back up.',
        '{name} wipes the sand away and stands tall again.',
      ],
      skip: [
        '{name}’s balance is gone; there is no strength behind anything.',
        '{name}’s footwork falls apart.',
      ],
      unskip: ['{name} finds solid footing again.', '{name} steadies.'],
    },
    rest: [
      '{name} steps back half a pace and evens out the breath.',
      '{name} lowers the weapon and takes two deep breaths.',
      '{name} settles the shoulders and takes a moment.',
    ],
    switchWeapon: [
      '{name} casts the old weapon aside and draws the {weapon}.',
      '{name} switches to the {weapon} with a quick turn of the hand.',
    ],
    drop: [
      '{name}’s weapon slips free and lands in the sand.',
      '{name} lets go of the weapon.',
      '{name} is empty-handed — fists are all that’s left.',
    ],
    death: [
      '{name} falls to the sand and does not move again.',
      '{name} sinks to the knees — then the rest follows.',
      '{name} lets go of the weapon. The sand soon drinks the blood.',
    ],
    surrender: [
      '{name} throws down the weapon and lies face-down in the sand.',
      '{name} raises both hands — it’s over.',
      '{name} backs against the wall and tosses the weapon away. The stands erupt in jeers.',
    ],
  },
  de: {
    bodyParts: {
      graze: [
        'am Handgelenk',
        'am Unterarm',
        'am Schienbein',
        'an der Braue',
        'an der Schulter',
        'am Handrücken',
      ],
      bleed: [
        'an der Schulter',
        'am äußeren Oberschenkel',
        'am Unterarm',
        'zwischen den Rippen',
        'an der Braue',
        'am Handgelenk',
      ],
      heavy: [
        'zwischen den Rippen',
        'in der Flanke',
        'am Rücken',
        'in der Leiste',
        'unter dem Schlüsselbein',
        'in der Nierengegend',
        'am Schulterblatt',
      ],
      savage: [
        'zwischen den Rippen',
        'am Hals',
        'im Gesicht',
        'in der Flanke',
        'unter dem Schlüsselbein',
        'an der Brust',
      ],
    },
    strikes: {
      BareHand: [
        'trifft {d} mit einer Geraden {part}',
        'erwischt {d} mit dem Ellbogen {part}',
        'geht auf Tuchfühlung und trifft {d} mit der Faust {part}',
        'nutzt die Lücke und erwischt {d} mit einem Haken {part}',
      ],
      Single: [
        'zieht das Kurzschwert schräg hoch und ritzt {d} {part}',
        'dreht das Handgelenk und sticht {d} {part}',
        'zieht die Klinge quer und streift {d} {part}',
        'drängt heran und trifft {d} mit dem Kurzschwert {part}',
      ],
      Double: [
        'holt mit dem Zweihänder weit aus und trifft {d} wuchtig {part}',
        'legt die Schulter hinein, und die Klinge trifft {d} {part}',
        'lässt den Zweihänder von oben niederfahren und erwischt {d} {part}',
        'fegt mit einem weiten Querhieb heran und trifft {d} {part}',
      ],
      Shield: [
        'trifft {d} mit dem Schildrand {part}',
        'wirft sich mit dem ganzen Schild gegen {d} und trifft {part}',
        'stößt mit der Schildkante zu und erwischt {d} {part}',
        'schiebt den Schild flach vor und trifft {d} {part}',
      ],
      Long: [
        'stößt den Speer vor, und die Spitze trifft {d} {part}',
        'schwingt den Schaft quer und trifft {d} {part}',
        'senkt den Speer und durchbohrt {d} {part}',
        'lässt die Speerspitze kreisen und sticht {d} {part}',
      ],
      Spire: [
        'schleudert den Wurfspeer, und er trifft {d} {part}',
        'wirft einen Speer, der pfeifend heranfliegt und {d} {part} trifft',
        'schickt einen kurzen Speer los, der {d} {part} durchschlägt',
      ],
      Arrow: [
        'lässt einen Pfeil fliegen, der {d} {part} trifft',
        'jagt einen Pfeil los, der {d} {part} durchschlägt',
        'lässt die Sehne singen, und die Pfeilspitze trifft {d} {part}',
        'schickt einen Pfeil hinüber, der {d} {part} erwischt',
      ],
    },
    wounds: {
      graze: [
        'kaum mehr als ein Kratzer.',
        'ein weißer Striemen, ohne Kraft dahinter.',
        'die Rüstung schluckt den Hieb.',
        'nur gestreift, kein Schaden.',
      ],
      bleed: [
        'Blut sickert.',
        'Blutperlen treten hervor.',
        'die Haut klafft einen Strich weit auf.',
        'ein Schnitt, das Blut rinnt herab.',
      ],
      heavy: [
        'Blut quillt hervor.',
        'ein dumpfer Schlag, {d} schwankt.',
        'der Hieb geht tief ins Fleisch.',
        '{d} wird einen halben Schritt zur Seite geworfen.',
      ],
      savage: [
        'Blut spritzt in den Sand.',
        'Knochen knacken.',
        '{d} ist auf einer Seite blutrot.',
        'ein ersticktes Stöhnen, {d} knickt fast ein.',
      ],
    },
    nearDeath: [
      '{name} stützt sich auf die Waffe, um nicht auf die Knie zu gehen.',
      '{name} atmet stoßweise, der Griff wird unsicher.',
      'Der Blick von {name} beginnt zu flackern.',
      'Die Ränge werden still – alle sehen, dass {name} nicht mehr lange durchhält.',
    ],
    miss: [
      '{a} schlägt ins Leere und wirbelt Sand auf.',
      '{a} verfehlt und streift nur den Schatten von {d}.',
      '{a} schlägt überhastet zu – ins Nichts.',
      '{a} kann den Schwung nicht halten; die Waffe fährt in den Sand.',
    ],
    dodge: [
      '{d} dreht sich weg, die Schneide streift nur Stoff.',
      '{d} lehnt sich einen Fingerbreit zurück – gerade genug.',
      '{d} setzt den Fuß um und ist schon nicht mehr da.',
      '{d} senkt die Schulter, und der Hieb geht ins Leere.',
    ],
    block: [
      '{d} fängt den Hieb mit dem Schild ab; ein dumpfer Schlag, die Wucht verpufft.',
      '{d} stellt den Schild schräg – Funken sprühen.',
      '{d} senkt den Schild eine Handbreit und nimmt den Schlag voll.',
    ],
    parry: [
      '{d} reißt die Waffe ({w}) quer – Stahl auf Stahl, Funken springen.',
      '{d} fängt den Hieb mit der Waffe ({w}) ab; ein heller Klang, und der Schlag ist abgelenkt.',
      '{d} lässt die Waffe ({w}) am Hieb entlanggleiten und lenkt ihn ins Leere.',
    ],
    noLos: [
      'Etwas steht im Weg; der Schuss geht fehl.',
      'Die Sicht ist verstellt – der Pfeil verschwindet irgendwo.',
    ],
    outOfRange: [
      '{a} streckt sich nach vorn – falsche Distanz, der Hieb bleibt aus.',
      '{a} hebt die Waffe und senkt sie wieder: {d} ist noch außer Reichweite.',
    ],
    state: {
      stun: ['{name} wird zu Boden geschmettert.', '{name} taumelt und geht zu Boden.'],
      unstun: [
        '{name} stemmt sich aus dem Sand hoch.',
        '{name} wischt sich den Sand ab und steht wieder aufrecht.',
      ],
      skip: [
        '{name} hat das Gleichgewicht verloren, keine Kraft im Stand.',
        'Die Schritte von {name} geraten durcheinander.',
      ],
      unskip: ['{name} steht wieder fest.', '{name} findet den Halt wieder.'],
    },
    rest: [
      '{name} weicht einen halben Schritt zurück und bringt den Atem in Ordnung.',
      '{name} senkt die Waffe und holt zweimal tief Luft.',
      '{name} lässt die Schultern sinken und verschnauft kurz.',
    ],
    switchWeapon: [
      '{name} wirft die Waffe fort und greift zu: {weapon}.',
      '{name} wechselt mit einer schnellen Handbewegung – jetzt: {weapon}.',
    ],
    drop: [
      'Die Waffe entgleitet {name} und fällt in den Sand.',
      '{name} lässt die Waffe los.',
      '{name} steht mit leeren Händen da – nur die Fäuste bleiben.',
    ],
    death: [
      '{name} fällt in den Sand und rührt sich nicht mehr.',
      '{name} sinkt auf die Knie – dann ganz.',
      '{name} lässt die Waffe los. Der Sand trinkt das Blut schnell auf.',
    ],
    surrender: [
      '{name} wirft die Waffe hin und bleibt im Sand liegen.',
      '{name} hebt beide Hände – es ist vorbei.',
      '{name} weicht an die Mauer zurück und wirft die Waffe weg. Die Ränge pfeifen.',
    ],
  },
}

export const NARRATION_LINES: Record<Foreign, NarrationLines> = {
  en: {
    battleBegin: 'The arena is set · {w}×{h}',
    round: 'Round {n}',
    intentAttack: '{who} sets sights on {target}',
    intentMove: '{who} shifts position',
    intentOther: '{who} · {tag}',
    actionTag: {
      attack: 'Attack',
      move: 'Move',
      rest: 'Rest',
      surrender: 'Yield',
      switch_weapon: 'Switch weapon',
      getup: 'Get up',
      reblance: 'Steady',
    },
    outOfRangeStat: 'Range [{rear}, {far}], target {dist} tiles away',
    rollStat: 'Hit {hit} vs dodge {dodge} → {result}',
    rollHit: 'hit',
    rollMiss: 'miss',
    damageStat: 'Damage = base {base} + roll {rand} + weapon {weapon}{buff} = {total}',
    damageBuff: ' × buff {mult}',
    hit: '{a} {strike} — {wound}',
    hpStat: '−{n} HP → {name} has {hp} left',
    staminaStat: 'Stamina {cur} / {max}',
    ammoStat: 'Ammo {n}',
    shieldStat: 'Shield {n}',
    shieldBroken: '{name}’s shield splinters — from here on only dodging helps',
    statSep: ' · ',
    draw: 'The horns sound — a draw',
    blueWins: 'Blue side victorious',
    redWins: 'Red side victorious',
    withMvp: '{verdict} — bravest of the day: {name}',
    tactic: {
      standard: '{name} fights as usual',
      deathmatch: '{name} is ordered to fight to the death — no yielding, until one falls',
      aggressive: '{name} is ordered to attack — press forward, nothing else',
      defensive: '{name} is ordered to hold — stand firm and let them come',
      skirmish: '{name} is ordered to skirmish — circle and strike, never trade blows',
      cautious: '{name} is ordered to play it safe — yield if it goes badly, life comes first',
    },
  },
  de: {
    battleBegin: 'Die Arena ist bereit · {w}×{h}',
    round: 'Runde {n}',
    intentAttack: '{who} nimmt {target} ins Visier',
    intentMove: '{who} wechselt die Position',
    intentOther: '{who} · {tag}',
    actionTag: {
      attack: 'Angriff',
      move: 'Bewegen',
      rest: 'Rasten',
      surrender: 'Aufgeben',
      switch_weapon: 'Waffenwechsel',
      getup: 'Aufstehen',
      reblance: 'Fangen',
    },
    outOfRangeStat: 'Reichweite [{rear}, {far}], Ziel {dist} Felder entfernt',
    rollStat: 'Treffer {hit} vs. Ausweichen {dodge} → {result}',
    rollHit: 'Treffer',
    rollMiss: 'Fehlschlag',
    damageStat: 'Schaden = Basis {base} + Wurf {rand} + Waffe {weapon}{buff} = {total}',
    damageBuff: ' × Buff {mult}',
    hit: '{a} {strike} – {wound}',
    hpStat: '−{n} HP → {name} hat noch {hp}',
    staminaStat: 'Ausdauer {cur} / {max}',
    ammoStat: 'Pfeile {n}',
    shieldStat: 'Schild {n}',
    shieldBroken: '{name}s Schild zerbricht – ab jetzt hilft nur noch Ausweichen',
    statSep: ' · ',
    draw: 'Das Horn ertönt – unentschieden',
    blueWins: 'Blau siegt',
    redWins: 'Rot siegt',
    withMvp: '{verdict} – Ehre des Tages: {name}',
    tactic: {
      standard: '{name} kämpft wie gewohnt',
      deathmatch: '{name} hat Befehl zum Kampf auf Leben und Tod – keine Aufgabe, bis einer fällt',
      aggressive: '{name} hat Befehl zum Angriff – nur nach vorn',
      defensive: '{name} hat Befehl zu halten – fest stehen und kommen lassen',
      skirmish: '{name} hat Befehl zum Plänkeln – umkreisen und zustechen, nie Schlag um Schlag',
      cautious: '{name} hat Befehl, vorsichtig zu sein – lieber aufgeben als sterben',
    },
  },
}

const WEAPON_NAMES: Record<Foreign, Record<string, string>> = {
  en: enGlossary.weapons,
  de: deGlossary.weapons,
}

/** 句中的武器名：英语小写（the short sword），德语名词本就大写 */
function proseWeapon(locale: Foreign, name: string): string {
  const w = WEAPON_NAMES[locale][name] ?? name
  return locale === 'en' ? w.charAt(0).toLowerCase() + w.slice(1) : w
}

/**
 * 当前语言的纪事词典。中文返回 undefined —— narrateBattle 默认就是中文，
 * 保证中文输出与 domain 原文逐字一致。
 */
export function narrationBook(locale: Locale): NarrationBook | undefined {
  if (locale === 'zh') return undefined
  const weapon = (name: string) => proseWeapon(locale, name)
  return {
    phrases: NARRATION_PHRASES[locale],
    lines: NARRATION_LINES[locale],
    weapon,
    skillLine: (e, nameOf) =>
      `${skillName(locale, e.skillName)} — ${skillText(locale, e, nameOf, weapon)}`,
    reasoning: (text) => reasoningText(locale, text),
  }
}
