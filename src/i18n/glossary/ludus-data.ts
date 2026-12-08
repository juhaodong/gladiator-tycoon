// 庄园经营区域的数据译文：设施 / 田产 / 远征 / 随机事件 / 宿舍与要价 / 原因提示。
// 中文原文在 data/ 与 domain/ 里，这里只放 en / de。字段名统一：
//   name   —— 名称（远征的 label、事件的 title、要价档的 label 都归到 name）
//   blurb  —— 一句话说明
//   其余字段各表自己的（effect1..3、latin、deathLine、text、hint）
// tests/i18n-ludus.spec.ts 会逐条检查 data/ 里的每一项在这里都有译文。

import type { LudusIssueCode } from '../../domain/progression/roster'

export type ForeignLocale = 'en' | 'de'
export type Fields = Record<string, string>

export interface LudusForeignData {
  /** key = FacilityKey */
  facility: Record<string, Fields>
  /** key = 中文档名（ESTATE_TIERS[i].name） */
  estate: Record<string, Fields>
  /** key = ExpeditionKind */
  expedition: Record<string, Fields>
  /** key = DailyEventKind；text 用 {a} {b} {name} {gold} {amount} {prestige} {influence} */
  event: Record<string, Fields>
  /** 市场目前没有需要翻译的数据条目，留着表以便 ludusText('market', …) 有处可查 */
  market: Record<string, Fields>
  /** key = AskKey（cheap / market / greedy）或宿舍档名（BARRACKS_TIERS[i].label） */
  roster: Record<string, Fields>
}

export const LUDUS_DATA: Record<ForeignLocale, LudusForeignData> = {
  en: {
    facility: {
      arena: {
        name: 'Grand Arena',
        latin: 'Harena',
        blurb: 'Your ring. Its size is the size of the battle grid.',
        effect1: '+3 ticket money per spectator; field 12×8',
        effect2: '+5 per spectator; up to 500 spectators; field 20×14; unlocks 2 terrain slots',
        effect3: '+8 per spectator; up to 1000; field 25×18; unlocks 4 terrain slots',
      },
      seating: {
        name: 'Stone Seating',
        latin: 'Cavea',
        blurb: 'A crowd that sits in comfort comes back.',
        effect1: 'Base crowd satisfaction +2',
        effect2: 'Satisfaction +5; post-fight crowd growth ×1.5',
        effect3: 'Satisfaction +10; unlocks private boxes, +20 gold a day',
      },
      training: {
        name: 'Training Hall',
        latin: 'Palaestra',
        blurb: 'Training a man costs less than buying one ready-made.',
        effect1: '1 training slot a day: +1 attribute or +2 main-weapon skill',
        effect2: '2 training slots a day',
        effect3: '3 training slots a day',
      },
      infirmary: {
        name: 'Infirmary',
        latin: 'Valetudinarium',
        blurb: 'Seven beds, a fifth-rank physician. The wounded lie here until they mend.',
        effect1: 'The wounded rest one day less (3 → 2)',
        effect2: 'The wounded rest only 1 day',
        effect3:
          'The wounded rest only 1 day; a better physician (death-defying cures in the works)',
      },
      smithy: {
        name: 'Smithy',
        latin: 'Fabrica',
        blurb: 'Shields mended, iron forged, fresh wares every day.',
        effect1: '2 low-grade weapons in stock daily; can repair shields',
        effect2: '4 a day, some high-grade; weapons can be upgraded L1→L2',
        effect3: '6 a day; upgrades up to L3; unlocks custom weapons',
      },
      kitchen: {
        name: 'Kitchen',
        latin: 'Culina',
        blurb: 'Feeds a whole house. Men who eat well heal faster.',
        effect1: 'Fighter food consumption −20%',
        effect2: 'Consumption −40%; +5 HP after a fight',
        effect3: 'Consumption −60%; automatic +10 HP before a fight',
      },
      brothel: {
        name: 'Brothel',
        latin: 'Lupanar',
        blurb: 'Everyone in town whose word carries spends the evening here. The money is a bonus.',
        effect1: '+40 gold and +3 influence a day',
        effect2: '+90 gold and +7 influence a day; “special guests” begin to call',
        effect3: '+180 gold and +14 influence a day; distinguished guests sometimes leave a gift',
      },
    },
    estate: {
      无田产: { name: 'No Land', blurb: 'Every grain has to be bought.' },
      城郊菜园: {
        name: 'Market Garden',
        blurb: 'Two plots and an old farmhand. Barely a mouthful.',
      },
      农庄: {
        name: 'Farmstead',
        blurb: 'A granary, a cattle shed, and six families hired to work it.',
      },
      庄园: {
        name: 'Villa Rustica',
        blurb: 'Olives, wheat, a few dozen sheep. People are starting to call you a landowner.',
      },
      田产: {
        name: 'Latifundium',
        blurb:
          'Land as far as the eye can see, and a mill of your own. In town they call it a fortune.',
      },
    },
    expedition: {
      escort: {
        name: 'Caravan Guard',
        blurb: 'Ride along with a merchant caravan. The road is mostly quiet, and so is the pay.',
        deathLine:
          'The caravan came back, and at the head count one was missing. No one could say on which stretch of road.',
      },
      garrison: {
        name: 'Frontier Duty',
        blurb:
          'Hold a stretch of wall for the legion. Rations aplenty, and the city owes you a favour when you return.',
        deathLine:
          'The name was struck from the relief roster. The legion said only “fallen”, and nothing more.',
      },
      raid: {
        name: 'Raid',
        blurb:
          'Out beyond the frontier wall. Everything brought back belonged to someone else — and more than one may not come back.',
        deathLine:
          'The band came back from beyond the wall a man short. No one went back to look; out there, you don’t turn back.',
      },
    },
    event: {
      brawl: {
        name: 'Tavern Brawl',
        text: '{a} and {b} came to blows in a tavern last night. Both took a beating and must lie up for a day.',
      },
      stranger: {
        name: 'Mysterious Stranger',
        text: 'A cloaked figure shoved {name} through your door. No money asked, no name left behind.',
      },
      patron: {
        name: 'Noble Patronage',
        text: 'The lord from the east side of the city has taken a liking to your house and sent over {gold} gold.',
      },
      fire: {
        name: 'Fire',
        text: 'Fire broke out in the back yard. By the time it was out, {amount} supplies had gone up in smoke.',
      },
      physician: {
        name: 'Miraculous Physician',
        text: 'A wandering physician passed by and set {name}’s bones — ready for the sand tomorrow.',
      },
      senator: {
        name: 'A Senator in the Stands',
        text: 'A senator watched the whole bout from his box. On his way out, he made a note of your name. (Prestige +{prestige})',
      },
      plague: {
        name: 'Roman Plague',
        text: 'Sickness is abroad in the city. Your whole house is bedridden; not one of them can fight.',
      },
      investor: {
        name: 'Mysterious Investor',
        text: 'Someone has been putting in a word for you around the city. You can’t say who, but doors are opening. (Influence +{influence})',
      },
    },
    market: {},
    roster: {
      cheap: { name: 'Cut-price', hint: 'Gone in a day or two' },
      market: { name: 'Market price', hint: 'Three to five days, likely sells' },
      greedy: { name: 'Top price', hint: 'Let them come to you — even odds it stays unsold' },
      土屋通铺: { name: 'Mud-Brick Bunkhouse' },
      加盖一排: { name: 'Extra Wing' },
      石砌宿舍: { name: 'Stone Barracks' },
      两层营房: { name: 'Two-Storey Barracks' },
    },
  },
  de: {
    facility: {
      arena: {
        name: 'Große Arena',
        latin: 'Harena',
        blurb: 'Deine Kampfstätte. Ihre Größe ist die Größe des Schlachtfelds.',
        effect1: '+3 Eintritt pro Zuschauer; Kampffeld 12×8',
        effect2: '+5 pro Zuschauer; bis zu 500 Zuschauer; Kampffeld 20×14; 2 Geländeplätze',
        effect3: '+8 pro Zuschauer; bis zu 1000; Kampffeld 25×18; 4 Geländeplätze',
      },
      seating: {
        name: 'Steinerne Ränge',
        latin: 'Cavea',
        blurb: 'Wer bequem sitzt, kommt wieder.',
        effect1: 'Grundzufriedenheit der Zuschauer +2',
        effect2: 'Zufriedenheit +5; Zuschauerzuwachs nach Kämpfen ×1,5',
        effect3: 'Zufriedenheit +10; Logen freigeschaltet, +20 Gold pro Tag',
      },
      training: {
        name: 'Übungshalle',
        latin: 'Palaestra',
        blurb: 'Einen Mann auszubilden ist billiger, als einen fertigen zu kaufen.',
        effect1: '1 Trainingsplatz pro Tag: +1 Attribut oder +2 Hauptwaffe',
        effect2: '2 Trainingsplätze pro Tag',
        effect3: '3 Trainingsplätze pro Tag',
      },
      infirmary: {
        name: 'Krankenstube',
        latin: 'Valetudinarium',
        blurb:
          'Sieben Betten, ein Arzt fünften Grades. Hier liegen die Verwundeten, bis sie genesen.',
        effect1: 'Verwundete liegen einen Tag weniger (3 → 2)',
        effect2: 'Verwundete liegen nur 1 Tag',
        effect3: 'Verwundete liegen nur 1 Tag; ein besserer Arzt (Wunderkuren in Arbeit)',
      },
      smithy: {
        name: 'Schmiede',
        latin: 'Fabrica',
        blurb: 'Schilde flicken, Eisen schmieden, jeden Tag neue Ware.',
        effect1: 'Täglich 2 einfache Waffen im Angebot; repariert Schilde',
        effect2: 'Täglich 4, auch hochwertige; Waffen verbesserbar L1→L2',
        effect3: 'Täglich 6; Verbesserung bis L3; Maßanfertigungen freigeschaltet',
      },
      kitchen: {
        name: 'Küche',
        latin: 'Culina',
        blurb: 'Macht ein ganzes Haus satt. Wer gut isst, heilt schneller.',
        effect1: 'Nahrungsverbrauch der Kämpfer −20 %',
        effect2: 'Verbrauch −40 %; +5 HP nach dem Kampf',
        effect3: 'Verbrauch −60 %; automatisch +10 HP vor dem Kampf',
      },
      brothel: {
        name: 'Bordell',
        latin: 'Lupanar',
        blurb:
          'Wer in der Stadt etwas zu sagen hat, verbringt hier den Abend. Das Geld ist Nebensache.',
        effect1: '+40 Gold und +3 Einfluss pro Tag',
        effect2: '+90 Gold und +7 Einfluss pro Tag; „besondere Gäste“ kommen vorbei',
        effect3:
          '+180 Gold und +14 Einfluss pro Tag; vornehme Gäste hinterlassen mitunter eine Spende',
      },
    },
    estate: {
      无田产: { name: 'Kein Land', blurb: 'Jedes Korn muss gekauft werden.' },
      城郊菜园: {
        name: 'Gemüsegarten',
        blurb: 'Zwei Äcker vor der Stadt, ein alter Bauer. Reicht kaum für einen Happen.',
      },
      农庄: {
        name: 'Gehöft',
        blurb: 'Eine Scheune, ein Viehstall und sechs Familien, die dafür arbeiten.',
      },
      庄园: {
        name: 'Landgut',
        blurb:
          'Oliven, Weizen, ein paar Dutzend Schafe. Man nennt dich allmählich einen Grundherrn.',
      },
      田产: {
        name: 'Latifundium',
        blurb:
          'Land, so weit das Auge reicht, und eine eigene Mühle. In der Stadt nennt man das ein Vermögen.',
      },
    },
    expedition: {
      escort: {
        name: 'Geleitschutz',
        blurb: 'Eine Handelskarawane begleiten. Meist ist die Straße ruhig – der Lohn ebenso.',
        deathLine:
          'Die Karawane kam zurück, und beim Durchzählen fehlte einer. Niemand konnte sagen, auf welchem Wegstück.',
      },
      garrison: {
        name: 'Grenzwacht',
        blurb:
          'Für die Legion einen Mauerabschnitt halten. Verpflegung reichlich, und die Stadt schuldet dir danach einen Gefallen.',
        deathLine:
          'Auf der Ablöseliste wurde dieser Name gestrichen. Die Legion sagte nur „gefallen“, sonst nichts.',
      },
      raid: {
        name: 'Raubzug',
        blurb:
          'Hinaus jenseits des Grenzwalls. Was zurückkommt, gehörte anderen – und nicht nur einer kommt nicht wieder.',
        deathLine:
          'Der Trupp kam von jenseits der Mauer mit weniger Männern zurück. Niemand ging zurück, um zu suchen – dort draußen dreht man nicht um.',
      },
    },
    event: {
      brawl: {
        name: 'Wirtshausschlägerei',
        text: '{a} und {b} sind gestern Nacht in einer Schenke aneinandergeraten. Beide haben etwas abbekommen und müssen einen Tag liegen.',
      },
      stranger: {
        name: 'Geheimnisvoller Fremder',
        text: 'Eine verhüllte Gestalt hat {name} vor deine Tür gestoßen – kein Geld verlangt, keinen Namen hinterlassen.',
      },
      patron: {
        name: 'Adlige Gönnerschaft',
        text: 'Der Herr aus dem Osten der Stadt hat Gefallen an deinem Haus gefunden und lässt dir {gold} Gold bringen.',
      },
      fire: {
        name: 'Feuer',
        text: 'Im Hinterhof ist Feuer ausgebrochen. Als es gelöscht war, waren {amount} Vorräte verbrannt.',
      },
      physician: {
        name: 'Wundersamer Arzt',
        text: 'Ein fahrender Arzt kam vorbei und hat {name} die Knochen gerichtet – morgen geht es wieder in die Arena.',
      },
      senator: {
        name: 'Ein Senator auf der Tribüne',
        text: 'Ein Senator hat den ganzen Kampf aus seiner Loge verfolgt. Beim Gehen hat er sich deinen Namen gemerkt. (Ansehen +{prestige})',
      },
      plague: {
        name: 'Römische Seuche',
        text: 'In der Stadt geht eine Seuche um. Dein ganzes Haus liegt darnieder, keiner kann antreten.',
      },
      investor: {
        name: 'Geheimnisvoller Geldgeber',
        text: 'Jemand hat in der Stadt ein gutes Wort für dich eingelegt. Wer, kannst du nicht sagen – aber es öffnen sich Türen. (Einfluss +{influence})',
      },
    },
    market: {},
    roster: {
      cheap: { name: 'Schleuderpreis', hint: 'In ein, zwei Tagen weg' },
      market: { name: 'Marktpreis', hint: 'Drei bis fünf Tage, geht wohl weg' },
      greedy: { name: 'Höchstpreis', hint: 'Wer will, beißt an – gut möglich, dass er dir bleibt' },
      土屋通铺: { name: 'Lehmhütte mit Strohlager' },
      加盖一排: { name: 'Angebauter Flügel' },
      石砌宿舍: { name: 'Steinerne Unterkunft' },
      两层营房: { name: 'Zweistöckige Kaserne' },
    },
  },
}

/**
 * 原因提示（LudusIssue）的三语模板。zh 与 domain/ 里拼出来的中文逐字一致（有测试守着）。
 * {name} 是斗士名，{facility} 是设施 key —— 渲染时分别经过名字转写与设施译名。
 */
export const ISSUE_TEXT: Record<LudusIssueCode, Record<'zh' | ForeignLocale, string>> = {
  'facility.maxed': {
    zh: '已经是顶级了',
    en: 'Already at the highest level',
    de: 'Bereits auf höchster Stufe',
  },
  'facility.gold': {
    zh: '需要 {cost} 金币（现有 {gold}）',
    en: 'Needs {cost} gold (you have {gold})',
    de: 'Benötigt {cost} Gold (vorhanden: {gold})',
  },
  'facility.blocked': {
    zh: '{facility}升不了：',
    en: 'Cannot upgrade {facility}: ',
    de: '{facility} kann nicht ausgebaut werden: ',
  },
  'estate.maxed': {
    zh: '田产已经到顶了。',
    en: 'Your estate cannot grow any further.',
    de: 'Dein Landbesitz kann nicht weiter wachsen.',
  },
  'estate.short': {
    zh: '还差 {short} 金币',
    en: '{short} gold short',
    de: 'Es fehlen {short} Gold',
  },
  'expedition.squadSize': {
    zh: '这趟要 {need} 人，现在选了 {have} 人',
    en: 'This job needs {need} {need|fighter|fighters}; you have picked {have}',
    de: 'Dieser Auftrag braucht {need} Kämpfer, gewählt sind {have}',
  },
  'expedition.influence': {
    zh: '影响力不够（要 {need}，现有 {have}）',
    en: 'Not enough influence (need {need}, have {have})',
    de: 'Zu wenig Einfluss (nötig {need}, vorhanden {have})',
  },
  'expedition.away': {
    zh: '{name} 已经在外面了',
    en: '{name} is already away',
    de: '{name} ist bereits unterwegs',
  },
  'expedition.injured': {
    zh: '{name} 还在养伤',
    en: '{name} is still recovering',
    de: '{name} kuriert noch eine Verletzung aus',
  },
  'expedition.gone': {
    zh: '{name} 不在册了',
    en: '{name} is no longer on the roster',
    de: '{name} steht nicht mehr im Kader',
  },
  'market.bought': {
    zh: '这个人今天已经被你买走了',
    en: 'You already bought this one today',
    de: 'Diesen hast du heute schon gekauft',
  },
  'market.short': {
    zh: '还差 {short} 金币',
    en: '{short} gold short',
    de: 'Es fehlen {short} Gold',
  },
  'market.noBed': {
    zh: '宿舍没有空床了',
    en: 'No free beds in the barracks',
    de: 'Keine freien Betten in der Unterkunft',
  },
  'roster.over': {
    zh: '宿舍超编（{used} 人挤 {beds} 张床）—— 先卖掉或退役几个',
    en: 'Barracks overcrowded ({used} {used|fighter|fighters} in {beds} {beds|bed|beds}) — sell or retire a few first',
    de: 'Unterkunft überbelegt ({used} Kämpfer auf {beds} {beds|Bett|Betten}) – erst ein paar verkaufen oder entlassen',
  },
  'roster.full': {
    zh: '宿舍住满了（{used} / {beds}）—— 先腾一张床',
    en: 'Barracks full ({used} / {beds}) — free up a bed first',
    de: 'Unterkunft voll ({used} / {beds}) – erst ein Bett frei machen',
  },
  'roster.gold': {
    zh: '需要 {cost} 金币（现有 {gold}）',
    en: 'Needs {cost} gold (you have {gold})',
    de: 'Benötigt {cost} Gold (vorhanden: {gold})',
  },
  'barracks.maxed': {
    zh: '宿舍已经扩到头了',
    en: 'The barracks cannot be expanded any further',
    de: 'Die Unterkunft lässt sich nicht weiter ausbauen',
  },
  'barracks.gold': {
    zh: '扩建要 {cost} 金币（现有 {gold}）',
    en: 'Expanding costs {cost} gold (you have {gold})',
    de: 'Der Ausbau kostet {cost} Gold (vorhanden: {gold})',
  },
  'save.funeral': {
    zh: '办不起葬礼 —— 金币或生活用品不够',
    en: 'You cannot afford a funeral — not enough gold or supplies',
    de: 'Eine Bestattung kannst du dir nicht leisten – zu wenig Gold oder Vorräte',
  },
  'fighter.notFound': {
    zh: '查无此人',
    en: 'No such fighter',
    de: 'Diesen Kämpfer gibt es nicht',
  },
  'fighter.listedSell': {
    zh: '这个人还挂在市场上 —— 先撤牌',
    en: 'This fighter is still up for sale — withdraw the listing first',
    de: 'Dieser Kämpfer steht noch zum Verkauf – erst das Angebot zurückziehen',
  },
  'fighter.alreadyListed': {
    zh: '已经挂着了',
    en: 'Already listed',
    de: 'Steht bereits zum Verkauf',
  },
  'training.noHall': {
    zh: '还没建训练机构',
    en: 'No training hall yet',
    de: 'Noch keine Trainingshalle',
  },
  'training.noSlots': {
    zh: '今天的训练名额用完了',
    en: 'No training slots left today',
    de: 'Heute keine Trainingsplätze mehr frei',
  },
  'training.trainedToday': {
    zh: '这个人今天已经练过了',
    en: 'Already trained today',
    de: 'Hat heute schon trainiert',
  },
  'training.notHealthy': {
    zh: '伤员、挂牌和出远门的人练不了',
    en: 'The injured, the listed and those abroad cannot train',
    de: 'Verletzte, zum Verkauf Stehende und Abwesende können nicht trainieren',
  },
  'training.capped': {
    zh: '这一项已经练到顶了',
    en: 'Already at the limit',
    de: 'Bereits am Limit',
  },
  'training.gold': {
    zh: '金币不够',
    en: 'Not enough gold',
    de: 'Nicht genug Gold',
  },
}

/** 多条原因之间的分隔符 */
export const ISSUE_SEP: Record<'zh' | ForeignLocale, string> = { zh: '；', en: '; ', de: '; ' }
