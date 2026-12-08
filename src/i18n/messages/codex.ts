// 百科（游戏内 Wiki）的文案。
//
// 条目本身（有哪些技能、武器多少伤害、设施几级）全部从 data/ 生成；
// 这里只放 data/ 里没有的东西：技能「实际做了什么」的说明、属性的用途、流派名、战斗术语。
// 技能说明按 domain/combat/skills.ts 的真实实现写 —— 改了技能效果要回来改这里。
// 数字能从 data/ 拿到的都用占位符（{n}），免得两处漂。

import { defineMessages } from './define'

export const codex = defineMessages({
  zh: {
    codex: {
      open: '百科',
      hint: '技能 · 天赋 · 武器 · 设施',
      talentTip:
        '性格词条：写进生平，也写进 AI 指挥官的提示词，影响交给 AI 指挥时的打法。不直接改数值。',
      kicker: 'CODEX',
      title: '角斗百科',
      sub: '技能、天赋、出身、武器、地形、设施，一页查清',
      search: '搜索名称或效果…',
      clear: '清除',
      noResult: '没有找到「{q}」相关的条目。',
      count: '{n} 条',
      all: '全部',
      cat: {
        skills: '技能',
        talents: '天赋 · 性格',
        cultures: '出身',
        attributes: '属性',
        weapons: '武器 · 流派',
        rarity: '稀有度',
        terrain: '地形',
        facilities: '设施',
        tactics: '军令',
        terms: '战斗术语',
      },
      blurb: {
        skills:
          '技能不能主动释放：到了触发时机，引擎按触发率掷骰，中了就生效。斗士随机带 1–4 个（看稀有度），出身还可能白送一两个。',
        talents:
          '天赋是斗士的性格词条，写进他的生平，也写进 AI 指挥官的提示词：交给 AI 指挥时，冷静的人更会等机会，狂战士更爱硬冲。它们不直接改数值。',
        cultures: '出身决定属性加成和自带技能，也决定外貌与 AI 指挥时的作风。',
        attributes:
          '六项属性决定生命、体力、命中、闪避和伤害。数值大致在稀有度基线上下浮动，可在训练机构花钱提升。',
        weapons:
          '每人有七项武器熟练度：最高的一项决定主武器（也就是他的流派），第二高的是腰间的副武器。远程武器弹药打光或被贴脸时会自动换手。',
        rarity: '稀有度决定技能数和属性、熟练度的基线，也决定身价。',
        terrain: '场地够大（优秀竞技场 2 级起）时，场上会摆出左右对称的地形。',
        facilities: '训练所里的七块地。每块 1–3 级；越高效果越好，维护费也越高。',
        tactics:
          '点将时给每个出战的人下一道令，整场有效。电脑对手也会领令，名帖上看得见。每道令都是取舍：死斗不许投降、看台沸腾、赢了声望最多，也死得最多；见好就收保命，但名声打折。',
        terms: '战斗纪事里常见的几个说法。',
      },
      skill: {
        always: '必定触发',
        trigger: '{timing} · {n}%',
        special: '特殊技能 · 不会随机抽到',
        rare: '稀有 · 抽中概率减半',
        giftedBy: '自带于：{list}',
        effect: '效果',
        flavor: '纪事',
        quote: '「{text}」',
      },
      skills: {
        沉重打击: '把对手击倒在地，对方下一次行动只能起身。',
        擒抱: '扑上去把对手按倒（击倒）。代价是自己兵器脱手，之后要么空拳、要么花一回合抽副武器。手持远程武器或对手已倒地时不触发。',
        快速拳击: '额外造成等于自身体质的伤害，并让对手敏捷 −1（本场有效）。',
        碎盾攻击: '只对持盾的对手生效：自己下一次命中伤害 ×1.3。',
        致命攻击: '再打出一份等于自身攻击力的额外伤害。',
        幽灵连击: '连击数达到 4 以上时，下一次命中伤害翻倍。',
        恩赐解脱: '对手正倒在地上时，直接处决。',
        力大无穷: '对手体力 −40，常常被迫停下来喘气。',
        连击: '立刻再攻击一次（连击本身不会再连）。',
        眩晕重击: '对手六项属性全部 −1，可叠加，持续到战斗结束。',
        缴械: '打飞对手的主武器：有副武器就被迫换上，没有就只剩拳头。',
        灵活脚步:
          '同一回合既能走又能打：走过去顺手一击（伤害 ×0.8），或打完往后撤（风筝）。两件事一起做时最多走 1/3 的路；被近战贴着时不能先撤再打。',
        跳跃攻击: '每场一次：第一次挪步时腾空跃进，下一次命中伤害 ×1.6。',
        偏斜: '闪开对手攻击后把它引偏，对手失衡、失去下一次行动。',
        迅捷: '整场每回合移动点 +4，闪避率 +8%。',
        快速回避: '闪避成功后，下一次闪避率 +30%（两回合内有效）。',
        灵活反击: '每场一次：闪开攻击后立刻反手一击。',
        致残攻击: '对手敏捷 −2（本场有效），越打越慢。',
        格挡反击: '用盾挡住或用兵器架开攻击后，花 10 体力立刻反击。',
        力竭一击: '攻击被盾挡住或被兵器架开时，花 20 体力立刻再扑一次。',
        绝境之虎: '每场一次：生命跌破 30% 时回复 30 生命，六项属性 +1 直到战斗结束。',
        嗜血渴望: '每次休整，已损失的生命每满 30% 换六项属性 +1，最多 +2（不会每回合再叠）。',
        震慑: '每场一次：开场一声吼，每个对手六项属性 −1，持续 5 回合。',
        全能之神: '每场一次：生命跌破 30% 时回复 30 生命，六项属性 +1 直到战斗结束。',
        毁灭化身: '每次命中都吸血（攻击力的 20%），下一击伤害翻倍。',
      },
      attr: {
        p0: '生命 = (200 + 体质×10) × 意志系数；体力 = (30 + 体质×3) × 意志系数；攻击力里占 体质×2，伤害浮动也更大。快速拳击按体质算伤害。',
        p1: '命中和闪避的主力；每回合移动点 = 6 + 敏捷；出手顺序也看敏捷；攻击力里占 敏捷×0.5。',
        p2: '不参与战斗。魅力高的斗士更有「星味」，上场能多拉观众、多卖门票。',
        p3: '让伤害往高处浮动，并提高不持盾时的闪避。',
        p4: '小幅提高命中，也提高不持盾时的闪避。',
        p5: '意志系数 = 1 + (意志 − 20)%，乘在生命和体力上。生命低于 30% 后每回合检定投降，意志越高越不肯认输。',
      },
      weapon: {
        range: '射程',
        rangeValue: '{a}–{b} 格',
        damage: '伤害',
        toughness: '韧性',
        ammo: '弹药',
        shield: '盾耐久',
        school: '流派',
        grip: '握法',
        gripValue: { one: '单手', two: '双手', off: '副手' },
        hands:
          '单手兵器（短剑、投枪、拳头）可以左臂配盾，双手兵器（双手剑、长枪、弓）不行。盾牌掌握最高的是鱼盔斗士：短剑 + 大盾。盾牌掌握排第二的人也带盾 —— 主兵器是单手的就一开场举着；是双手的就背在身后，换到腰间的短剑时再举起来。',
        armour: '韧性差会改伤害：每比对手的兵器高 1 点，伤害 +1%；低 1 点则 −1%。',
        falloff: '射程超过 3 格的武器，每隔 5 格伤害 ×0.95。',
        schools: {
          BareHand: {
            name: '拳斗士',
            desc: '两只头那么大的拳套。只能打贴身的人，但不怕被缴械。',
          },
          Single: {
            name: '色雷斯斗士',
            desc: '弯刃短剑，近战里最均衡的选择。单手兵器，盾牌掌握够好的人左臂还能再配一面盾。',
          },
          Double: { name: '蛮族勇士', desc: '比人还宽的大剑，能隔一格砍到人，韧性高。' },
          Shield: {
            name: '鱼盔斗士',
            desc: '左臂半人高的大盾、右手短剑，两样同时在手：出手用短剑的数值，挨打时先比一次命中，挡住就由盾吃下伤害。盾碎了短剑照拿，只能靠闪避。换成双手兵器时盾背到身后，不挡。',
          },
          Long: { name: '重装枪斗士', desc: '超长的枪，1 到 3 格都能刺到，韧性最高之一。' },
          Spire: {
            name: '轻装投枪兵',
            desc: '背着两支投枪，单发伤害最高，但贴身（1 格内）扔不出去，扔完就换副武器。',
          },
          Arrow: {
            name: '弓斗士',
            desc: '射程最远、箭最多，可 2 格以内拉不开弓，被贴脸只能后撤或换武器。',
          },
        },
      },
      culture: {
        bonus: '属性加成',
        gifted: '自带技能',
        none: '无',
        style: '作风',
      },
      rare: {
        slots: '技能数',
        baseProp: '属性基线',
        baseWeapon: '熟练度基线',
        odds: '出现概率',
        value: '身价',
      },
      terrain: {
        pillar: {
          name: '立柱',
          desc: '石柱：不能站，也挡视线，远程打不穿它。',
        },
        platform: {
          name: '高台',
          desc: '走上去多花 {move} 移动点。站在台上打台下的人：命中 +{hit}，伤害 ×{dmg}，视线能越过 {los} 格墙。',
        },
        pit: {
          name: '沙坑',
          desc: '走进去移动消耗 ×{move}。站在坑里出近战，伤害 ×{dmg}；在坑里挨打时更难闪开（{dodge}）。',
        },
      },
      facility: {
        level: '{n} 级',
        cost: '建造 {n}',
        upkeep: '每日',
        optIn: '新档默认不开放',
      },
      terms: {
        stun: {
          name: '击倒',
          desc: '倒在地上，下一次行动只能用来起身（花 {n} 体力）。倒地的人会被「恩赐解脱」处决。',
        },
        skip: { name: '失衡', desc: '站不稳，失去下一次行动，用来稳住身子。' },
        stamina: {
          name: '体力',
          desc: '每次出手花 {attack}，用盾挡一下花 {block}，移动也要花。体力见底就只能休息；每回合自然回复 {regen}。',
        },
        combo: {
          name: '连击数',
          desc: '每命中一次 +1，被闪开或落空就清零。四连以上会点燃「幽灵连击」。',
        },
        nearDeath: {
          name: '濒死',
          desc: '生命跌到上限的 {n}% 以下，也是开始想投降的线。「绝境之虎」「全能之神」在这时爆发，一场一次。',
        },
        surrender: {
          name: '投降',
          desc: '生命低于上限的 {n}% 后，每回合按意志检定一次是否认输。投降的人保住性命，但输掉这场。',
        },
        rest: {
          name: '休整',
          desc: '每过一个回合（一轮所有人行动完）就是一次休整：体力回复，「嗜血渴望」在这时涨档，「震慑」在第一次休整时吼。',
        },
      },
    },
  },
  en: {
    codex: {
      open: 'Codex',
      hint: 'Skills · traits · weapons · facilities',
      talentTip:
        'A personality word: part of the life story and of the AI commander’s prompt, so it shapes how the fighter plays under AI command. It changes no numbers directly.',
      kicker: 'CODEX',
      title: 'Arena Codex',
      sub: 'Skills, traits, origins, weapons, terrain and facilities in one place',
      search: 'Search names or effects…',
      clear: 'Clear',
      noResult: 'Nothing matches “{q}”.',
      count: '{n} {n|entry|entries}',
      all: 'All',
      cat: {
        skills: 'Skills',
        talents: 'Traits',
        cultures: 'Origins',
        attributes: 'Attributes',
        weapons: 'Weapons & schools',
        rarity: 'Rarity',
        terrain: 'Terrain',
        facilities: 'Facilities',
        tactics: 'Orders',
        terms: 'Combat terms',
      },
      blurb: {
        skills:
          'Skills are never cast by hand: when their moment comes, the engine rolls the trigger chance and they fire if it hits. A fighter carries 1–4 random skills (by rarity), and some origins grant one or two more for free.',
        talents:
          'Traits are personality words. They go into the fighter’s life story and into the AI commander’s prompt: under AI command a calm fighter waits for an opening, a berserker charges. They do not change any numbers directly.',
        cultures:
          'Origin sets attribute bonuses and gifted skills, and shapes looks and fighting style under AI command.',
        attributes:
          'Six attributes drive health, stamina, hit, dodge and damage. Values scatter around the rarity baseline and can be raised at the Training Hall.',
        weapons:
          'Every fighter has seven weapon proficiencies: the highest picks the main weapon (and so the school), the second highest is the sidearm. Ranged fighters switch hands automatically when out of ammo or crowded.',
        rarity:
          'Rarity sets the number of skills, the attribute and proficiency baselines, and the price.',
        terrain:
          'Once the arena is big enough (Arena level 2+), mirrored terrain is laid out on both halves.',
        facilities:
          'The seven plots of your school. Each has levels 1–3; higher levels do more and cost more to keep.',
        tactics:
          'When you pick your squad, give each fighter one order for the whole bout. Opponents get orders too, shown on the match card. Every order is a trade-off: to the death means no yielding, a roaring crowd and the most prestige, but also the most deaths; playing it safe keeps them alive at a cost to your name.',
        terms: 'Words you will keep meeting in the battle chronicle.',
      },
      skill: {
        always: 'Always triggers',
        trigger: '{timing} · {n}%',
        special: 'Special skill · never rolled at random',
        rare: 'Rare · half as likely to be rolled',
        giftedBy: 'Gifted to: {list}',
        effect: 'Effect',
        flavor: 'Chronicle',
        quote: '“{text}”',
      },
      skills: {
        沉重打击: 'Knocks the opponent down; their next action can only be getting up.',
        擒抱: 'Tackles the opponent to the ground (knockdown). The price: your own weapon drops, so you fight barehanded or spend a turn drawing the sidearm. Does not fire with a ranged weapon or on an opponent already down.',
        快速拳击:
          'Deals extra damage equal to your Constitution and lowers the opponent’s Agility by 1 for the fight.',
        碎盾攻击: 'Only against a shield-bearer: your next landed blow deals ×1.3 damage.',
        致命攻击: 'Deals a second helping of damage equal to your attack power.',
        幽灵连击: 'With a combo of 4 or more, your next landed blow deals double damage.',
        恩赐解脱: 'If the opponent is lying on the ground, executes them outright.',
        力大无穷: 'Opponent loses 40 stamina and often has to stop and catch their breath.',
        连击: 'Attack again at once (the follow-up cannot chain again).',
        眩晕重击: 'All six of the opponent’s attributes −1, stacking, until the fight ends.',
        缴械: 'Knocks the main weapon away: they switch to their sidearm, or fight with fists if they have none.',
        灵活脚步:
          'Moves and attacks in the same turn: strike on arrival (×0.8 damage) or shoot and step back (kiting). Doing both allows only a third of the usual movement; no stepping back to shoot while a melee foe is in reach.',
        跳跃攻击:
          'Once per fight: leaps in on the first step; the next landed blow deals ×1.6 damage.',
        偏斜: 'After dodging, turns the blow aside: the attacker is off balance and loses their next action.',
        迅捷: '+4 movement points every turn and +8% dodge chance for the whole fight.',
        快速回避: 'After a successful dodge, the next dodge chance is +30% (within two rounds).',
        灵活反击: 'Once per fight: strikes back right after dodging.',
        致残攻击: 'Opponent’s Agility −2 for the fight; they slow down blow by blow.',
        格挡反击:
          'After blocking with a shield or parrying with a weapon, spends 10 stamina to counter-attack at once.',
        力竭一击:
          'When your attack is blocked by a shield or parried, spends 20 stamina to lunge again.',
        绝境之虎:
          'Once per fight, when health drops below 30%: restores 30 health and +1 to all six attributes until the fight ends.',
        嗜血渴望:
          'At every breather, +1 to all six attributes for each full 30% of health lost, up to +2 (it does not stack again each round).',
        震慑: 'Once per fight: an opening roar costs every opponent 1 from all six attributes for 5 rounds.',
        全能之神:
          'Once per fight, when health drops below 30%: restores 30 health and +1 to all six attributes until the fight ends.',
        毁灭化身:
          'Every hit drains blood (20% of attack power) and doubles the next blow’s damage.',
      },
      attr: {
        p0: 'Health = (200 + CON×10) × will factor; stamina = (30 + CON×3) × will factor; attack power includes CON×2, and damage swings wider. Quick Jab deals CON damage.',
        p1: 'The main driver of hit and dodge; movement per turn = 6 + AGI; turn order follows AGI; attack power includes AGI×0.5.',
        p2: 'Plays no part in combat. Charismatic fighters have star power: they draw a bigger crowd and sell more tickets.',
        p3: 'Pushes damage rolls upward and improves dodging when not carrying a shield.',
        p4: 'Slightly improves hit chance and improves dodging when not carrying a shield.',
        p5: 'Will factor = 1 + (WIL − 20)%, applied to health and stamina. Below 30% health a fighter checks every turn whether to yield; higher Willpower holds out longer.',
      },
      weapon: {
        range: 'Range',
        rangeValue: '{a}–{b} cells',
        damage: 'Damage',
        toughness: 'Toughness',
        ammo: 'Ammo',
        shield: 'Shield HP',
        school: 'School',
        grip: 'Grip',
        gripValue: { one: 'One-handed', two: 'Two-handed', off: 'Off-hand' },
        hands:
          'One-handed weapons (short sword, javelin, fists) can take a shield on the left arm; two-handed ones (greatsword, spear, bow) cannot. A fighter whose best skill is the shield is a murmillo: short sword + scutum. If the shield is their second-best skill they carry one too — raised from the start with a one-handed main weapon, or slung on the back behind a two-handed one and raised once they switch to the short sword at their belt.',
        armour:
          'Toughness difference changes damage: each point above the opponent’s weapon adds 1%, each point below takes 1% off.',
        falloff:
          'Weapons that reach beyond 3 cells lose damage ×0.95 for every 5 cells of distance.',
        schools: {
          BareHand: {
            name: 'Pugil',
            desc: 'Cestus gloves the size of a head. Only reaches adjacent foes, but can never be disarmed.',
          },
          Single: {
            name: 'Thraex',
            desc: 'A curved short sword — the most balanced melee choice. One-handed, so a fighter good enough with a shield carries one on the other arm.',
          },
          Double: {
            name: 'Barbarian',
            desc: 'A greatsword wider than a man; reaches two cells and has high toughness.',
          },
          Shield: {
            name: 'Murmillo',
            desc: 'A half-height scutum on the left arm and a short sword in the right, both at once: attacks use the sword’s numbers; incoming blows roll to hit a second time and a block puts the damage on the shield. A broken shield leaves the sword and only dodging. With a two-handed weapon the shield is slung on the back and blocks nothing.',
          },
          Long: {
            name: 'Hoplomachus',
            desc: 'An extra-long spear that reaches 1–3 cells, with among the highest toughness.',
          },
          Spire: {
            name: 'Veles',
            desc: 'Two javelins on the back: the hardest single hit in the game, but useless within 1 cell; once thrown, switch to the sidearm.',
          },
          Arrow: {
            name: 'Sagittarius',
            desc: 'Longest range and most ammo, but cannot draw within 2 cells — when crowded, back off or switch.',
          },
        },
      },
      culture: {
        bonus: 'Attribute bonus',
        gifted: 'Gifted skills',
        none: 'None',
        style: 'Style',
      },
      rare: {
        slots: 'Skills',
        baseProp: 'Attribute base',
        baseWeapon: 'Proficiency base',
        odds: 'Odds',
        value: 'Value',
      },
      terrain: {
        pillar: {
          name: 'Pillar',
          desc: 'Stone column: cannot be stood on and blocks line of sight; missiles do not pass.',
        },
        platform: {
          name: 'Platform',
          desc: 'Stepping up costs {move} extra movement. From the platform against someone below: hit +{hit}, damage ×{dmg}, and you see over {los} cell of wall.',
        },
        pit: {
          name: 'Sand pit',
          desc: 'Moving in costs ×{move}. Melee from inside the pit deals ×{dmg} damage, and dodging there is harder ({dodge}).',
        },
      },
      facility: {
        level: 'Level {n}',
        cost: 'Build {n}',
        upkeep: 'Daily',
        optIn: 'Off by default in new saves',
      },
      terms: {
        stun: {
          name: 'Knocked down',
          desc: 'On the ground: the next action can only be getting up ({n} stamina). A downed fighter can be executed by Mercy Stroke.',
        },
        skip: { name: 'Off balance', desc: 'Unsteady: the next action is lost regaining footing.' },
        stamina: {
          name: 'Stamina',
          desc: 'Each attack costs {attack}, each shield block {block}, and moving costs some too. Out of stamina means resting; {regen} comes back every round.',
        },
        combo: {
          name: 'Combo',
          desc: '+1 per hit, reset by a dodge or a miss. Four or more lights up Phantom Combo.',
        },
        nearDeath: {
          name: 'Near death',
          desc: 'Health below {n}% of max, where a fighter starts thinking about yielding. Cornered Tiger and Omnipotent erupt here, once per fight.',
        },
        surrender: {
          name: 'Yield',
          desc: 'Below {n}% health, a fighter checks Willpower every turn to decide whether to give up. Those who yield live, but lose the bout.',
        },
        rest: {
          name: 'Breather',
          desc: 'Every round (once everyone has acted) is a breather: stamina comes back, and Bloodlust and Intimidate trigger.',
        },
      },
    },
  },
  de: {
    codex: {
      open: 'Lexikon',
      hint: 'Fertigkeiten · Wesenszüge · Waffen · Gebäude',
      talentTip:
        'Ein Charakterwort: Teil der Lebensgeschichte und des KI-Prompts, prägt also den Kampfstil unter KI-Befehl. Zahlen ändert es nicht direkt.',
      kicker: 'CODEX',
      title: 'Arena-Lexikon',
      sub: 'Fertigkeiten, Wesenszüge, Herkunft, Waffen, Gelände und Gebäude auf einen Blick',
      search: 'Namen oder Wirkung suchen…',
      clear: 'Leeren',
      noResult: 'Nichts gefunden zu „{q}“.',
      count: '{n} {n|Eintrag|Einträge}',
      all: 'Alle',
      cat: {
        skills: 'Fertigkeiten',
        talents: 'Wesenszüge',
        cultures: 'Herkunft',
        attributes: 'Attribute',
        weapons: 'Waffen & Schulen',
        rarity: 'Seltenheit',
        terrain: 'Gelände',
        facilities: 'Gebäude',
        tactics: 'Befehle',
        terms: 'Kampfbegriffe',
      },
      blurb: {
        skills:
          'Fertigkeiten werden nie von Hand ausgelöst: Kommt ihr Moment, würfelt die Engine die Auslösechance, und bei Erfolg wirken sie. Ein Kämpfer trägt 1–4 zufällige Fertigkeiten (je nach Seltenheit), manche Herkünfte schenken ein oder zwei dazu.',
        talents:
          'Wesenszüge sind Charakterwörter. Sie stehen in der Lebensgeschichte und im Prompt des KI-Kommandanten: Unter KI-Befehl wartet ein ruhiger Kämpfer auf eine Lücke, ein Berserker stürmt los. Zahlen ändern sie nicht direkt.',
        cultures:
          'Die Herkunft bestimmt Attributboni und geschenkte Fertigkeiten, dazu Aussehen und Kampfstil unter KI-Befehl.',
        attributes:
          'Sechs Attribute bestimmen Leben, Ausdauer, Treffer, Ausweichen und Schaden. Die Werte streuen um die Basis der Seltenheit und lassen sich in der Trainingshalle steigern.',
        weapons:
          'Jeder Kämpfer hat sieben Waffenkenntnisse: Die höchste bestimmt die Hauptwaffe (und damit die Schule), die zweithöchste die Zweitwaffe. Fernkämpfer wechseln selbst, wenn die Munition ausgeht oder der Gegner zu nah ist.',
        rarity: 'Die Seltenheit bestimmt Anzahl der Fertigkeiten, Basiswerte und Preis.',
        terrain:
          'Ist die Arena groß genug (Arena ab Stufe 2), wird gespiegeltes Gelände auf beiden Hälften verteilt.',
        facilities:
          'Die sieben Bauplätze deiner Schule. Jeder hat Stufe 1–3; höhere Stufen leisten mehr und kosten mehr Unterhalt.',
        tactics:
          'Beim Aufstellen gibst du jedem Kämpfer einen Befehl für den ganzen Kampf. Auch Gegner bekommen Befehle, sichtbar auf der Ankündigung. Jeder Befehl ist ein Tausch: Auf Leben und Tod heißt keine Aufgabe, tobende Ränge und das meiste Ansehen, aber auch die meisten Toten; Auf Nummer sicher hält sie am Leben, kostet aber Ruf.',
        terms: 'Begriffe, die in der Kampfchronik immer wieder auftauchen.',
      },
      skill: {
        always: 'Löst immer aus',
        trigger: '{timing} · {n} %',
        special: 'Sonderfertigkeit · nie zufällig gezogen',
        rare: 'Selten · halb so oft gezogen',
        giftedBy: 'Geschenkt an: {list}',
        effect: 'Wirkung',
        flavor: 'Chronik',
        quote: '„{text}“',
      },
      skills: {
        沉重打击: 'Wirft den Gegner zu Boden; seine nächste Aktion kann nur das Aufstehen sein.',
        擒抱: 'Reißt den Gegner zu Boden (niedergeworfen). Der Preis: Die eigene Waffe fällt, also Fäuste oder eine Runde für die Zweitwaffe. Wirkt nicht mit Fernwaffe oder gegen einen, der schon liegt.',
        快速拳击:
          'Zusätzlicher Schaden in Höhe der eigenen Konstitution, dazu Gewandtheit des Gegners −1 für den Kampf.',
        碎盾攻击: 'Nur gegen Schildträger: Dein nächster Treffer macht ×1,3 Schaden.',
        致命攻击: 'Noch einmal Schaden in Höhe deiner Angriffskraft obendrauf.',
        幽灵连击: 'Ab einer Serie von 4 macht dein nächster Treffer doppelten Schaden.',
        恩赐解脱: 'Liegt der Gegner am Boden, wird er auf der Stelle hingerichtet.',
        力大无穷: 'Der Gegner verliert 40 Ausdauer und muss oft erst Luft holen.',
        连击: 'Sofort noch einmal angreifen (der Nachschlag kettet nicht weiter).',
        眩晕重击: 'Alle sechs Attribute des Gegners −1, stapelbar, bis Kampfende.',
        缴械: 'Schlägt die Hauptwaffe weg: Er greift zur Zweitwaffe oder kämpft mit Fäusten, wenn er keine hat.',
        灵活脚步:
          'Bewegen und angreifen in derselben Runde: im Ankommen zuschlagen (×0,8 Schaden) oder schießen und zurückweichen. Beides zusammen erlaubt nur ein Drittel der Bewegung; wer im Nahkampf gebunden ist, kann nicht erst ausweichen und dann schießen.',
        跳跃攻击:
          'Einmal pro Kampf: springt beim ersten Schritt heran; der nächste Treffer macht ×1,6 Schaden.',
        偏斜: 'Nach dem Ausweichen lenkt er den Hieb ab: Der Angreifer verliert das Gleichgewicht und seine nächste Aktion.',
        迅捷: 'Den ganzen Kampf +4 Bewegungspunkte pro Zug und +8 % Ausweichchance.',
        快速回避:
          'Nach erfolgreichem Ausweichen: nächste Ausweichchance +30 % (innerhalb von zwei Runden).',
        灵活反击: 'Einmal pro Kampf: schlägt direkt nach dem Ausweichen zurück.',
        致残攻击: 'Gewandtheit des Gegners −2 für den Kampf; er wird Hieb um Hieb langsamer.',
        格挡反击:
          'Nach einem Schildblock oder einer Parade: 10 Ausdauer für einen sofortigen Gegenangriff.',
        力竭一击: 'Wird dein Angriff geblockt oder pariert: 20 Ausdauer für einen zweiten Vorstoß.',
        绝境之虎:
          'Einmal pro Kampf, unter 30 % Leben: 30 Leben zurück und alle sechs Attribute +1 bis Kampfende.',
        嗜血渴望:
          'Bei jeder Atempause: alle sechs Attribute +1 je volle 30 % verlorenes Leben, höchstens +2 (stapelt nicht jede Runde neu).',
        震慑: 'Einmal pro Kampf: Ein Eröffnungsbrüllen kostet jeden Gegner 5 Runden lang 1 auf allen sechs Attributen.',
        全能之神:
          'Einmal pro Kampf, unter 30 % Leben: 30 Leben zurück und alle sechs Attribute +1 bis Kampfende.',
        毁灭化身:
          'Jeder Treffer saugt Blut (20 % der Angriffskraft) und verdoppelt den Schaden des nächsten Hiebs.',
      },
      attr: {
        p0: 'Leben = (200 + KON×10) × Willensfaktor; Ausdauer = (30 + KON×3) × Willensfaktor; Angriffskraft enthält KON×2, und der Schaden streut stärker. Schneller Hieb macht KON Schaden.',
        p1: 'Treibt Treffer und Ausweichen; Bewegung pro Zug = 6 + GEW; die Zugreihenfolge folgt GEW; Angriffskraft enthält GEW×0,5.',
        p2: 'Spielt im Kampf keine Rolle. Charismatische Kämpfer haben Starpower: Sie ziehen mehr Publikum und verkaufen mehr Karten.',
        p3: 'Schiebt Schadenswürfe nach oben und verbessert das Ausweichen ohne Schild.',
        p4: 'Verbessert leicht die Trefferchance und das Ausweichen ohne Schild.',
        p5: 'Willensfaktor = 1 + (WIL − 20) %, auf Leben und Ausdauer. Unter 30 % Leben prüft ein Kämpfer jeden Zug, ob er aufgibt; hoher Wille hält länger durch.',
      },
      weapon: {
        range: 'Reichweite',
        rangeValue: '{a}–{b} Felder',
        damage: 'Schaden',
        toughness: 'Härte',
        ammo: 'Munition',
        shield: 'Schild-LP',
        school: 'Schule',
        grip: 'Griff',
        gripValue: { one: 'Einhändig', two: 'Zweihändig', off: 'Nebenhand' },
        hands:
          'Einhandwaffen (Kurzschwert, Wurfspeer, Fäuste) lassen den linken Arm für einen Schild frei, Zweihandwaffen (Bidenhänder, Speer, Bogen) nicht. Wer den Schild am besten beherrscht, ist Murmillo: Kurzschwert + Scutum. Ist der Schild die zweitbeste Fertigkeit, trägt man ihn ebenfalls – mit einer Einhandwaffe von Anfang an erhoben, hinter einer Zweihandwaffe auf dem Rücken, bis man zum Kurzschwert am Gürtel wechselt.',
        armour:
          'Der Härteunterschied ändert den Schaden: Jeder Punkt über der gegnerischen Waffe gibt +1 %, jeder darunter −1 %.',
        falloff:
          'Waffen mit mehr als 3 Feldern Reichweite verlieren je 5 Felder Abstand Schaden ×0,95.',
        schools: {
          BareHand: {
            name: 'Pugil',
            desc: 'Caestus-Handschuhe so groß wie ein Kopf. Trifft nur Nachbarn, kann aber nie entwaffnet werden.',
          },
          Single: {
            name: 'Thraex',
            desc: 'Ein gebogenes Kurzschwert – die ausgewogenste Nahkampfwahl. Einhändig, wer gut genug mit dem Schild ist, trägt am anderen Arm noch einen.',
          },
          Double: {
            name: 'Barbar',
            desc: 'Ein Bidenhänder breiter als ein Mann; reicht zwei Felder weit, hohe Härte.',
          },
          Shield: {
            name: 'Murmillo',
            desc: 'Links ein mannshoher Schild, rechts ein Kurzschwert, beides zugleich: Angriffe nutzen die Werte des Schwerts, eingehende Hiebe würfeln ein zweites Mal auf Treffer, ein Block geht auf den Schild. Ist er zerbrochen, bleibt das Schwert und nur noch Ausweichen. Mit einer Zweihandwaffe hängt der Schild auf dem Rücken und blockt nichts.',
          },
          Long: {
            name: 'Hoplomachus',
            desc: 'Ein überlanger Speer mit 1–3 Feldern Reichweite und sehr hoher Härte.',
          },
          Spire: {
            name: 'Veles',
            desc: 'Zwei Wurfspeere auf dem Rücken: der härteste Einzeltreffer, aber nutzlos auf 1 Feld; danach zur Zweitwaffe greifen.',
          },
          Arrow: {
            name: 'Sagittarius',
            desc: 'Größte Reichweite, meiste Munition, doch innerhalb von 2 Feldern kein Spannen – bedrängt heißt zurückweichen oder wechseln.',
          },
        },
      },
      culture: {
        bonus: 'Attributbonus',
        gifted: 'Geschenkte Fertigkeiten',
        none: 'Keine',
        style: 'Stil',
      },
      rare: {
        slots: 'Fertigkeiten',
        baseProp: 'Attributbasis',
        baseWeapon: 'Kenntnisbasis',
        odds: 'Chance',
        value: 'Wert',
      },
      terrain: {
        pillar: {
          name: 'Säule',
          desc: 'Steinsäule: nicht begehbar, versperrt die Sicht; Geschosse gehen nicht hindurch.',
        },
        platform: {
          name: 'Podest',
          desc: 'Hinaufsteigen kostet {move} Bewegung extra. Vom Podest gegen jemanden darunter: Treffer +{hit}, Schaden ×{dmg}, und Sicht über {los} Feld Mauer.',
        },
        pit: {
          name: 'Sandgrube',
          desc: 'Hineingehen kostet ×{move}. Nahkampf aus der Grube macht ×{dmg} Schaden, und Ausweichen darin ist schwerer ({dodge}).',
        },
      },
      facility: {
        level: 'Stufe {n}',
        cost: 'Bau {n}',
        upkeep: 'Täglich',
        optIn: 'In neuen Spielständen standardmäßig aus',
      },
      terms: {
        stun: {
          name: 'Niedergeworfen',
          desc: 'Am Boden: Die nächste Aktion kann nur Aufstehen sein ({n} Ausdauer). Wer liegt, kann durch Gnadenstoß hingerichtet werden.',
        },
        skip: {
          name: 'Aus dem Gleichgewicht',
          desc: 'Wackelig: Die nächste Aktion geht fürs Fangen drauf.',
        },
        stamina: {
          name: 'Ausdauer',
          desc: 'Jeder Angriff kostet {attack}, jeder Schildblock {block}, Bewegung kostet auch. Ohne Ausdauer bleibt nur Ausruhen; pro Runde kommen {regen} zurück.',
        },
        combo: {
          name: 'Serie',
          desc: '+1 pro Treffer, zurückgesetzt durch Ausweichen oder Fehlschlag. Ab vier zündet die Geisterkombo.',
        },
        nearDeath: {
          name: 'Dem Tod nahe',
          desc: 'Leben unter {n} % des Maximums, ab hier denkt ein Kämpfer ans Aufgeben. Tiger in der Enge und Allmacht brechen hier aus, einmal pro Kampf.',
        },
        surrender: {
          name: 'Aufgeben',
          desc: 'Unter {n} % Leben prüft ein Kämpfer jeden Zug mit seinem Willen, ob er aufgibt. Wer aufgibt, überlebt, verliert aber den Kampf.',
        },
        rest: {
          name: 'Atempause',
          desc: 'Jede Runde (wenn alle gehandelt haben) ist eine Atempause: Ausdauer kehrt zurück, Blutrausch und Einschüchtern lösen aus.',
        },
      },
    },
  },
})
