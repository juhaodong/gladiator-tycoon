// 剧情、老教头的提示、经理手册、训练面板的文案。
// 段落结构（谁说第几句）在 data/story.ts；这里按 tale.beats.{id}.l{n} 存台词，n 从 1 起。

import { defineMessages } from './define'

export const story = defineMessages({
  zh: {
    training: {
      title: '训练',
      noHall: '院里还没有训练机构。去训练所建一座（{cost} 金币），这里就能练人了。',
      slots: '今日名额 {left} / {total}',
      trainedToday: '今天在练功，不上场。',
      weapon: '主武器 · {name}',
      hint: '属性一次 +{attr}，主武器熟练一次 +{prof}。越往上练越贵；能练到多高由出身决定。',
      capped: '到顶',
      btn: '练',
      cap: '上限 {n}',
    },
    tale: {
      speakers: {
        cassius: '卡西乌斯',
        rufus: '鲁弗斯',
        valeria: '瓦莱里娅',
        aulus: '奥鲁斯',
        narrator: '',
      },
      roles: {
        cassius: '老教头',
        rufus: '红鹰学校的经理',
        valeria: '退役的角斗士',
        aulus: '帝都的赛会官',
        narrator: '',
      },
      kind: {
        tale: '剧情',
        tip: '老教头的话',
      },
      next: '继续',
      done: '知道了',
      skip: '跳过',
      reward: '获得：影响力 +{n}',
      rewardGold: '获得：金币 +{n}',
      go: {
        market: '去市场',
        training: '去训练所',
      },
      beats: {
        prologue: {
          l1: '你就是新主人？……我叫卡西乌斯，这院子的教头。前主人走的那天，别人都散了，我没走。',
          l2: '别看这里破。二十年前，这片沙地上出过一个连赢四十场的人。那时候看台是满的。',
          l3: '河对岸红鹰学校的鲁弗斯已经派人来问过价了。他说等你撑不过这一季，他半价收这块地。',
          l4: '那就让他等着。先去市场挑个能打的 —— 剩下的，我一样一样教你。',
        },
        firstWin: {
          l1: '看台上第一次有人喊出了这所学校的名字。声音不大，但确实有。',
          l2: '赢了就是赢了。今晚给他加一碗肉。……明天还得接着赢。',
          l3: '（一封短信）听说你们赢了一场街坊赛。恭喜。红鹰扫地的杂役也打过这种比赛。',
        },
        firstWeekly: {
          l1: '周赛来了。看台坐满的那种，不是街坊的板凳。',
          l2: '周赛要有影响力才递得上名帖，还得一次派两个人。一个人再能打，也挡不住两把剑。',
          l3: '哟，新经理。周赛的沙地是见过血的 —— 别让你的人在这儿丢你的脸。',
        },
        firstDeath: {
          l1: '……我埋过很多人。每一个的名字我都记得。这一个也会记得。',
          l2: '沙地不还人。下回上场之前，看清对手的战力；伤没好透的，别让他上。',
        },
        debt: {
          l1: '听说你向放贷人伸手了？日息八分，滚起来可比沙地上的血流得快。',
          l2: '我的报价一直有效：这院子，连同你的债，我一起收。',
          l3: '别理他。还债的期限从第一次借那天算，续借不会往后推。卖个人、少花点、先把粮的账算清 —— 院子不能丢。',
        },
        status3: {
          l1: '元老院的差役送来一卷请柬：月度锦标的名册上，有了你的位置。随请柬一起来的，还有几位元老的人情。',
          l2: '……有点意思。月度锦标见。我会派我最好的三个人。',
          l3: '三人一队。从今天起，你得有三个靠得住的人，不是一个。',
        },
        monthly: {
          l1: '月度锦标开了。三人一队，全城都在看。够得上名册就去，够不上就记着它 —— 下个月它还在。',
          l2: '红鹰的人已经在场边热身了。你来不来，我都赢。',
        },
        finaleEve: {
          l1: '终局赛就在眼前。没有门槛，谁都能上 —— 对面也会是这一季最硬的人。全城都会来看。',
          l2: '鲁弗斯在赌坊押了一大笔，赌你的人站不到最后。',
          l3: '挑三个最好的，伤着的别带。今晚让他们睡个好觉。',
        },
        endingWon: {
          l1: '终局赛最后一声号角落下的时候，整座看台喊的是这所学校的名字。',
          l2: '……我收回那个报价。下个赛季，红鹰会准备好的。',
          l3: '二十年了，这院子的墙上又能挂新名字了。……干得好，主人。',
        },
        endingLost: {
          l1: '终局赛散场的时候，看台上没人喊这所学校的名字。',
          l2: '我说过的。不过 —— 你撑完了一整季，比我想的久。',
          l3: '院子还在，人还在。新的一季，从明天开始。',
        },
        tipInjury: {
          l1: '有人受伤了。伤员要躺几天，伤没好的上不了场 —— 点将的时候他不会出现。',
          l2: '医疗房能让人好得快：一级少躺一天，二级只躺一天。还有，别把快打残的人一直往沙地上送 —— 死了就没了。',
        },
        tipGates: {
          l1: '看见名帖上写着「影响力需 30」「社会地位需 3 级」了吗？高档的比赛都有门槛。',
          l2: '声望靠赢，场子越大涨得越多；攒够了，社会地位就升一级。影响力每天自己长一点。够不上的场子，名帖上会写着差什么。',
        },
        tipFood: {
          l1: '粮仓快见底了。仓里没粮的那天，院子会按五金币一份自动去买 —— 那是抢钱的价。钱也不够，就只能借。',
          l2: '城外买块地（庄园）最稳；或者派几个人出去远征，他们在外面不吃你的，回来还带粮。',
        },
        tipTraining: {
          l1: '训练机构建好了。去斗士档案里挑一项练：属性一次加一点，主武器熟练一次加两点。',
          l2: '每天能练几个人看训练机构的等级，练过的人当天就不上场了。越往上练越贵，能练多高由出身定 —— 普通出身练满，也顶得上一个优秀的。',
        },
        tipAudience: {
          l1: '自办的门票看你的观众盘。观众盘靠赢、靠打得好看往上涨；输了、冷场了会掉。',
          l2: '开头观众少，自办挣不了几个钱；观众盘攒起来以后，它才是院子最大的进项。观众盘到顶了，就该扩竞技场了。',
        },
        tipBeds: {
          l1: '床都睡满了。想再进人，就得先让一个人走。',
          l2: '卖给中介当天成交但压价狠；挂到市场卖得高些，但得等；退役不给钱，立刻腾床。宿舍也能扩建。',
        },
        s2Open: {
          l1: '新的一季开张了。城里传话：今年的场子更大，彩头更厚 —— 来打的人也更狠。',
          l2: '上一季的账，我一笔一笔记着呢。今年红鹰背后有了新东家，金子多得能把沙地铺平。',
          l3: '你院里那几个人，我会让他们一个一个在全城面前跪下。',
          l4: '他找到靠山了。对手会比去年硬 —— 咱们的人也得比去年硬。练人，补人，别停。',
        },
        s2Valeria: {
          l1: '午后，一个披斗篷的女人走进院子，腰上挂着一张旧弓。卡西乌斯手里的木剑掉在了地上。',
          l2: '老东西，还活着呢。……二十年前在这片沙地上连赢四十场的那个人，是我。',
          l3: '瓦莱里娅。你退役那天全城都去送你，后来就再没人见过你。',
          l4: '我嫁了个粮商，他死了，钱留下了。听说鲁弗斯想吞了这院子 —— 我可不答应。',
          l5: '这些金子拿去，补几个能打的人。别让我后悔。',
        },
        s2Scheme: {
          l1: '我在赌坊听见的：鲁弗斯买通了赛会的书记，往你的对手名单里塞他最狠的人。',
          l2: '证据呢？……沙地上见真章，经理。哭的人可没有彩头拿。',
          l3: '名帖上的对手看清楚再上。打不过的就换一场，或者等你的人练出来。别拿命去赌他的局。',
        },
        s2FinaleEve: {
          l1: '明天的终局赛，鲁弗斯把红鹰的家底全押上了。赢了，这城里就再没人提什么「半价收地」。',
          l2: '挑最好的三个，伤着的留下。',
          l3: '……瓦莱里娅当年最后一场的前夜，我也是这么说的。',
        },
        s2EndingWon: {
          l1: '红鹰的旗倒在了终局赛的沙地上。鲁弗斯的东家当晚就撤了钱。',
          l2: '……行，我认了。这城里你说了算 —— 至少这一季。',
          l3: '二十年了，我又听见看台喊这院子的名字。比我自己赢的时候还响。',
          l4: '墙上又多了一个名字。下一季……听说帝都要来人。',
        },
        s2EndingLost: {
          l1: '终局赛散场，红鹰的人绕着沙地走了一圈，看台上喊的是他们的名字。',
          l2: '看见了吗？靠山就是靠山。明年这院子是谁的，还不一定。',
          l3: '输一场死不了人。我输过，也站起来过。钱我照样出。',
          l4: '院子还在。听说下一季帝都要来人 —— 那才是真正的机会。',
        },
        s3Open: {
          l1: '一封盖着帝都火漆的信送到了城里：皇帝的庆典赛会要从各城挑人，赛会官奥鲁斯不日就到。',
          l2: '帝都的大斗兽场……我这辈子只在门口站过。这一季打出名声，你的人就能走进去。',
          l3: '帝都只看两样：赢，和赢得好看。观众盘、口碑，现在都是本钱。',
        },
        s3Aulus: {
          l1: '赛会官奥鲁斯来了。他不坐贵宾席，偏偏坐在最普通的石阶上。',
          l2: '我看了你的人三场。不坏。可帝都要的不是「不坏」，是能让五万人站起来的那种。',
          l3: '我手里有几位元老的人情，可以借你一份。拿它把名帖递到更大的场子去。',
          l4: '他是在挑人，也是在挑你。',
          l5: '季末的终局赛，我会坐在第一排。别让我白跑一趟。',
        },
        s3Rufus: {
          l1: '……别那样看我。我不是来使坏的。',
          l2: '帝都的人来了。咱们两家在城里斗得再凶，在帝都眼里也都是乡下院子。这个月，我的场子你随便借着练。',
          l3: '鲁弗斯也会服软。我活得够久，什么都见过了。',
          l4: '别谢我。你要是在帝都丢脸，丢的是这座城的脸。',
        },
        s3FinaleEve: {
          l1: '明天我坐第一排。赢了，帝都的庆典赛会上就有你的名字。',
          l2: '我替你押了全部身家。……开玩笑的，一半。',
          l3: '去睡吧，主人。明天之后，这院子就不只是城里的院子了。',
        },
        s3EndingWon: {
          l1: '终局赛的最后一击落下，看台上的人同时站了起来。第一排的奥鲁斯也站着。',
          l2: '帝都的庆典赛会，你的院子有一席之地。皇帝会记住这个名字。',
          l3: '……该死。我真心替你高兴。别告诉别人。',
          l4: '二十年前，我以为这院子完了。……谢谢你，主人。',
          l5: '故事讲到这里告一段落。院子还开着，赛季还会一季一季地来 —— 传奇墙上还有很多空位。',
        },
        s3EndingLost: {
          l1: '终局赛散场。第一排的奥鲁斯合上了手里的蜡板。',
          l2: '今年不是你。可我记下这个院子了 —— 帝都每年都要人。',
          l3: '喂，明年还打不打？我可不想跟一个丧气的人做对手。',
          l4: '三季了，院子还在，人还在，墙上有名字。这已经比我想的多了。',
          l5: '故事讲到这里告一段落。院子还开着，赛季还会一季一季地来 —— 传奇墙上还有很多空位。',
        },
        tipSeason: {
          l1: '这一季快到头了。第三十天收工的时候，元老院会按你这一季挣下的声望评个级，从 F 到 S。',
          l2: '评级越高，季末的赏赐越厚：拨款、人情、名师，挑一样。院里战绩最好的人会挂上传奇墙。下一季的对手更强，彩头也更厚。',
        },
      },
    },
    season: {
      kicker: 'Finis Temporis',
      title: '第 {n} 季落幕',
      subtitle: '元老院的评定',
      ratingLabel: '赛季评级',
      ratings: {
        F: '黯然离场',
        D: '小有名气',
        C: '业内人士',
        B: '城中名流',
        A: '竞技场之王',
        S: '永世留名',
      },
      stats: {
        prestige: '净挣声望',
        fights: '出场',
        wins: '胜场',
        purse: '进账',
        fallen: '阵亡',
        finale: '终局赛',
      },
      finale: {
        won: '赢下',
        lost: '落败',
        none: '没打',
      },
      wall: '挂上传奇墙',
      wallNone: '这一季没有人能挂上墙。',
      record: '{wins} 胜 / {fights} 场',
      boonsTitle: '季末赏赐 · 挑一份',
      boons: {
        grant: {
          name: '城邦拨款',
          desc: '金币 +{n}',
        },
        favor: {
          name: '元老的人情',
          desc: '影响力 +{n}',
        },
        drill: {
          name: '名师指点',
          desc: '全院主武器熟练 +{n}（不超过上限）',
        },
      },
      claim: '收下，开下一季',
      next: '第 {n} 季：城里的场子更大 —— 对手战力 ×{p}，城邦彩头 ×{g}。',
      stamp: '本季声望 +{p} · 评级 {r}',
      stampNext: '再 {need} 声望到 {r}',
    },
    handbook: {
      open: '经理手册',
      kicker: 'Liber Lanistae',
      title: '经理手册',
      subtitle: '卡西乌斯口述 · 院子里的规矩',
      close: '合上',
      rulesTab: '规矩',
      storyTab: '往事',
      noStory: '还没有发生什么值得记下来的事。',
      replay: '重读',
      legendTab: '传奇墙',
      noLegend: '墙上还空着。第一季落幕时，院里战绩最好的人会挂上来。',
      legendLine: '第 {season} 季 · 评级 {rating}',
      chapter: {
        '1': '第一季 · 破院子',
        '2': '第二季 · 红鹰的报复',
        '3': '第三季 · 帝都来信',
        tips: '老教头的话',
      },
      sections: {
        loop: {
          title: '一季三十天',
          body: '每天看一眼今日赛程：打受邀的比赛，或者自办一场，然后收工。收工时斗士吃粮、设施收维护费、伤员养伤、偶尔出点事，市场换一批人。每 7 天一场周赛，第 15 天月度锦标，第 25 天跨城邀请赛，第 30 天终局赛。',
        },
        matches: {
          title: '受邀与门槛',
          body: '受邀的比赛赢了拿城邦的彩头，输了不赔钱。档次越高彩头越厚，但要影响力、声望或社会地位才递得上名帖。对手有多强，一半看档次，一半看你派出的人 —— 所以你的人越强，就越容易赢。',
        },
        hosting: {
          title: '自办与观众',
          body: '自办一天只能一场：先掏主办费、自己定票价，门票分成归你，没有彩头。来多少人看观众盘、口碑和出场斗士的名气。观众盘靠赢和精彩的比赛涨，上限由竞技场等级决定。观众少的时候自办不划算。',
        },
        training: {
          title: '训练',
          body: '建了训练机构，每天就有训练名额（一级一个、二级两个、三级三个）。在斗士档案里挑一项练：属性 +1 或主武器熟练 +2，越往上越贵，上限由出身决定。练过的人当天不能出战。',
        },
        injury: {
          title: '伤病与死亡',
          body: '血打到三成以下会受伤，要静养几天才能上场，医疗房能缩短。被打死就是死了 —— 讣告送来时可以办一场葬礼（花一点钱，观众会记你的好），或者草草处理。',
        },
        food: {
          title: '粮食',
          body: '每个斗士每天吃两份生活用品，有些设施也要吃。生活用品只有两个来源：庄园（花钱买地，每天产）和远征（派人出去，回来带）。仓里空了会按 5 金币一份自动去买。',
        },
        debt: {
          title: '借贷与破产',
          body: '钱不够买粮时，院子会自动向放贷人借，日息 8%，复利。从第一次借款那天起 15 天内必须还清，续借不延期；还不上，这院子就不是你的了 —— 这是这个游戏唯一的输法。',
        },
        roster: {
          title: '进人与出手',
          body: '市场每天摆四个看得见的人，明码标价；船货是 300 金币盲抽，平均更划算但全凭运气。床位有限：卖给中介、挂市场、退役都能腾床。劫掠远征偶尔会带回俘虏。',
        },
        economy: {
          title: '钱从哪来，到哪去',
          body: '进项：受邀彩头、自办门票、远征、妓院（如果建了）。出项：设施维护费、买人、训练、主办费、买粮、利息。开局钱紧，先把人凑齐、打小赛；观众盘起来之后，钱就该花在升设施、练人和买更好的人上。',
        },
        season: {
          title: '赛季与传奇墙',
          body: '三十天一季。第 30 天收工时这一季落幕：按这一季净挣的声望评级（F 到 S），院里战绩最好的活人挂上传奇墙，再从拨款、人情、名师里挑一份赏赐，评级越高给得越多。新一季城里的场子更大：对手更强，城邦彩头更厚，声望和门槛不变。前三季各有一段故事。',
        },
      },
    },
  },
  en: {
    training: {
      title: 'Training',
      noHall:
        'There is no training hall yet. Build one in the ludus ({cost} gold) and you can train here.',
      slots: 'Slots today {left} / {total}',
      trainedToday: 'Training today — sits out the bouts.',
      weapon: 'Main weapon · {name}',
      hint: 'Attributes +{attr} per session, main weapon +{prof}. Each step costs more; how far one can go depends on their birth.',
      capped: 'Maxed',
      btn: 'Train',
      cap: 'Cap {n}',
    },
    tale: {
      speakers: {
        cassius: 'Cassius',
        rufus: 'Rufus',
        valeria: 'Valeria',
        aulus: 'Aulus',
        narrator: '',
      },
      roles: {
        cassius: 'Old trainer',
        rufus: 'Master of the Red Eagle school',
        valeria: 'Retired gladiatrix',
        aulus: 'Games official from the capital',
        narrator: '',
      },
      kind: {
        tale: 'Story',
        tip: 'Word from Cassius',
      },
      next: 'Next',
      done: 'Got it',
      skip: 'Skip',
      reward: 'Gained: influence +{n}',
      rewardGold: 'Gained: gold +{n}',
      go: {
        market: 'To the market',
        training: 'To the ludus',
      },
      beats: {
        prologue: {
          l1: 'So you’re the new master? …I’m Cassius, trainer of this place. The day the old master left, everyone scattered. I stayed.',
          l2: 'Don’t mind how shabby it looks. Twenty years ago a man won forty bouts in a row on this sand. The stands were full back then.',
          l3: 'Rufus of the Red Eagle school, across the river, already sent someone to ask the price. He says when you fail this season, he’ll take the land at half.',
          l4: 'Let him wait. First go to the market and pick someone who can fight — the rest I’ll teach you, one thing at a time.',
        },
        firstWin: {
          l1: 'For the first time, someone in the stands shouted this school’s name. Not loudly — but they did.',
          l2: 'A win is a win. An extra bowl of meat for him tonight. …And tomorrow we win again.',
          l3: '(A short note) I hear you won a street bout. Congratulations. Red Eagle’s sweepers have fought those too.',
        },
        firstWeekly: {
          l1: 'The weekly bout is here. Full stands — not the neighbours’ benches.',
          l2: 'You need influence to get your name on a weekly card, and you send two at once. However good one man is, he can’t stop two swords.',
          l3: 'Well, the new master. The weekly sand has seen blood — don’t let your people shame you out there.',
        },
        firstDeath: {
          l1: '…I’ve buried many men. I remember every name. I’ll remember this one too.',
          l2: 'The sand gives nobody back. Next time, read the opponent’s strength before you send anyone — and keep the half-healed off the card.',
        },
        debt: {
          l1: 'I hear you went to the moneylender? Eight per cent a day — that runs faster than blood on the sand.',
          l2: 'My offer stands: this ludus, and your debt along with it. I’ll take both.',
          l3: 'Ignore him. The deadline counts from the day you first borrowed — borrowing again won’t push it back. Sell someone, spend less, get the food bill under control. We don’t lose the ludus.',
        },
        status3: {
          l1: 'A senate messenger brings a scroll: there is a place for you on the monthly championship roll. With it come the goodwill of a few senators.',
          l2: '…Interesting. See you at the monthly. I’ll send my best three.',
          l3: 'Teams of three. From today you need three men you can rely on, not one.',
        },
        monthly: {
          l1: 'The monthly championship is on. Teams of three, the whole city watching. If you made the roll, go. If not, remember it — it comes again next month.',
          l2: 'Red Eagle’s fighters are already warming up. Come or don’t — I win either way.',
        },
        finaleEve: {
          l1: 'The season finale is at hand. No gates — anyone can enter, and the other side will be the hardest of the season. The whole city will watch.',
          l2: 'Rufus has put a fortune on it at the betting house — that your people won’t be standing at the end.',
          l3: 'Pick your best three, leave the wounded home. Let them sleep well tonight.',
        },
        endingWon: {
          l1: 'When the last horn of the finale sounded, the whole arena was shouting this school’s name.',
          l2: '…I withdraw my offer. Next season, Red Eagle will be ready.',
          l3: 'Twenty years — and there’s a new name to hang on these walls. …Well done, master.',
        },
        endingLost: {
          l1: 'When the finale crowd went home, nobody was shouting this school’s name.',
          l2: 'I told you so. Still — you lasted a whole season. Longer than I thought.',
          l3: 'The ludus is still here, and so are we. A new season starts tomorrow.',
        },
        tipInjury: {
          l1: 'Someone’s hurt. The wounded rest for a few days and can’t fight until they heal — they won’t show up when you pick a squad.',
          l2: 'An infirmary speeds that up: level one saves a day, level two means a single day in bed. And don’t keep sending a half-broken man onto the sand — dead is dead.',
        },
        tipGates: {
          l1: 'See the cards that say “needs 30 influence” or “needs social rank 3”? The bigger bouts all have gates.',
          l2: 'Prestige comes from winning — the bigger the bout, the more you get — and enough of it raises your rank. Influence grows a little every day. A card you can’t enter says what you’re missing.',
        },
        tipFood: {
          l1: 'The stores are nearly empty. The day they run out, the ludus buys at five gold a unit — robbery. If the gold runs out too, we borrow.',
          l2: 'Land outside the walls (an estate) is the steady answer. Or send a few men on an expedition: abroad they don’t eat your stores, and they come back with supplies.',
        },
        tipTraining: {
          l1: 'The training hall is up. Open a fighter’s record and pick something to train: +1 to an attribute, or +2 to the main weapon.',
          l2: 'The hall’s level sets how many can train each day, and whoever trains sits out that day. Each step costs more, and birth sets the ceiling — though a common-born fighter trained to the top can match a skilled one.',
        },
        tipAudience: {
          l1: 'The gate at your own shows depends on your fanbase. It grows when you win and put on a good show; it shrinks when you lose or bore them.',
          l2: 'Early on, hosting barely pays. Once the fanbase grows, it becomes the ludus’s biggest income. When the fanbase hits its cap, it’s time to enlarge the arena.',
        },
        tipBeds: {
          l1: 'Every bed is taken. To bring someone new in, someone has to go.',
          l2: 'The broker pays on the spot but pays badly; the market pays better but takes time; retiring pays nothing but frees the bed at once. The barracks can be expanded too.',
        },
        s2Open: {
          l1: 'A new season opens. Word in the city: bigger games this year, fatter purses — and harder men to fight.',
          l2: 'I kept count of last season, every line of it. The Red Eagle has a new patron now, with gold enough to pave the sand.',
          l3: 'Those fighters of yours — I’ll have them kneel one by one in front of the whole city.',
          l4: 'He’s found a backer. The opponents will be tougher than last year, so ours had better be too. Train, recruit, don’t stop.',
        },
        s2Valeria: {
          l1: 'In the afternoon a cloaked woman walks into the yard, an old bow at her hip. The wooden sword drops from Cassius’s hand.',
          l2: 'Still alive, old man. … The one who won forty in a row on this sand twenty years ago — that was me.',
          l3: 'Valeria. The whole city saw you off the day you retired, and nobody has seen you since.',
          l4: 'I married a grain merchant. He died; the money didn’t. I hear Rufus wants to swallow this place. Not while I’m around.',
          l5: 'Take this gold and buy some fighters who can hold a blade. Don’t make me regret it.',
        },
        s2Scheme: {
          l1: 'Heard it at the gambling house: Rufus has bribed the games clerk to stack your opponent lists with his hardest men.',
          l2: 'Proof? … The sand decides, manager. Nobody pays a purse for crying.',
          l3: 'Read the names on the card before you go. If you can’t win it, pick another bout or wait until your people are trained. Don’t bet lives on his game.',
        },
        s2FinaleEve: {
          l1: 'Rufus has staked everything the Red Eagle owns on tomorrow’s finale. Win it, and nobody in this city will talk about buying this yard at half price again.',
          l2: 'Pick your best three. Leave the wounded home.',
          l3: '… I said the same words the night before Valeria’s last fight.',
        },
        s2EndingWon: {
          l1: 'The Red Eagle’s banner falls on the finale sand. That same night Rufus’s patron pulls his money.',
          l2: '… Fine. I concede. This city is yours — for this season, at least.',
          l3: 'Twenty years, and I hear the stands shout this yard’s name again. Louder than when I won myself.',
          l4: 'Another name for the wall. Next season … they say someone is coming from the capital.',
        },
        s2EndingLost: {
          l1: 'The finale ends with the Red Eagle walking a lap of the sand, their name in the stands’ mouths.',
          l2: 'See that? A patron is a patron. Whose yard this is next year — we’ll see.',
          l3: 'One loss never killed anyone. I’ve lost, and got up again. My money stays.',
          l4: 'The yard still stands. They say someone is coming from the capital next season — that’s the real chance.',
        },
        s3Open: {
          l1: 'A letter with the capital’s seal reaches the city: the Emperor’s festival games will draw fighters from every city, and the games official Aulus is on his way.',
          l2: 'The great amphitheatre of the capital … I only ever stood at its gate. Make a name this season and your people could walk inside.',
          l3: 'The capital cares about two things: winning, and winning beautifully. Your crowd and your reputation are capital now.',
        },
        s3Aulus: {
          l1: 'The games official Aulus arrives. He skips the box of honour and sits on the plainest stone step.',
          l2: 'I watched your people three times. Not bad. But the capital doesn’t want ‘not bad’ — it wants the kind that brings fifty thousand to their feet.',
          l3: 'I hold a few favours from senators. I can lend you one. Use it to get your name into bigger games.',
          l4: 'He’s choosing fighters. He’s choosing you, too.',
          l5: 'I’ll be in the front row at the season’s finale. Don’t waste my trip.',
        },
        s3Rufus: {
          l1: '… Don’t look at me like that. I’m not here to make trouble.',
          l2: 'The capital has come. However hard our two houses fight here, to them we’re both country yards. This month, use my training ground as you like.',
          l3: 'Even Rufus can bend. I’ve lived long enough to see everything.',
          l4: 'Don’t thank me. If you embarrass yourself in the capital, it’s this whole city you embarrass.',
        },
        s3FinaleEve: {
          l1: 'Tomorrow I sit in the front row. Win, and your name goes to the Emperor’s festival.',
          l2: 'I bet everything I own on you. … Joking. Half.',
          l3: 'Go to sleep, master. After tomorrow this yard won’t just belong to the city.',
        },
        s3EndingWon: {
          l1: 'The final blow lands and the whole stand rises at once. In the front row, Aulus is on his feet too.',
          l2: 'There is a place for your yard at the Emperor’s festival. He will remember this name.',
          l3: '… Damn it. I’m truly glad for you. Don’t tell anyone.',
          l4: 'Twenty years ago I thought this yard was finished. … Thank you, master.',
          l5: 'Here the story pauses. The yard stays open, the seasons keep coming — and the legend wall has plenty of room.',
        },
        s3EndingLost: {
          l1: 'The finale ends. In the front row, Aulus closes his wax tablet.',
          l2: 'Not you, not this year. But I’ve noted this yard — the capital needs fighters every year.',
          l3: 'Hey. Fighting next year or not? I’d hate a rival who sulks.',
          l4: 'Three seasons, and the yard still stands, our people still stand, and there are names on the wall. More than I ever expected.',
          l5: 'Here the story pauses. The yard stays open, the seasons keep coming — and the legend wall has plenty of room.',
        },
        tipSeason: {
          l1: 'The season is nearly done. When you end day thirty, the Senate grades you on the prestige you earned this season, from F to S.',
          l2: 'The better the grade, the richer the reward: a grant, a favour or a master trainer — pick one. Your best fighter goes up on the legend wall. Next season’s opponents are tougher, and the purses fatter.',
        },
      },
    },
    season: {
      kicker: 'Finis Temporis',
      title: 'Season {n} ends',
      subtitle: 'The Senate’s verdict',
      ratingLabel: 'Season grade',
      ratings: {
        F: 'Faded away',
        D: 'Making a name',
        C: 'Insider',
        B: 'City notable',
        A: 'King of the arena',
        S: 'Immortal',
      },
      stats: {
        prestige: 'Prestige earned',
        fights: 'Bouts',
        wins: 'Wins',
        purse: 'Earnings',
        fallen: 'Fallen',
        finale: 'Finale',
      },
      finale: {
        won: 'Won',
        lost: 'Lost',
        none: 'Not fought',
      },
      wall: 'Onto the legend wall',
      wallNone: 'Nobody this season earned a place on the wall.',
      record: '{wins} W / {fights} {fights|bout|bouts}',
      boonsTitle: 'Season reward · pick one',
      boons: {
        grant: {
          name: 'City grant',
          desc: 'Gold +{n}',
        },
        favor: {
          name: 'Senators’ favour',
          desc: 'Influence +{n}',
        },
        drill: {
          name: 'Master trainer',
          desc: 'Every fighter’s main weapon +{n} (up to their cap)',
        },
      },
      claim: 'Accept and start the next season',
      next: 'Season {n}: bigger games in the city — opponent strength ×{p}, city purses ×{g}.',
      stamp: 'Season prestige +{p} · grade {r}',
      stampNext: '{need} more prestige to {r}',
    },
    handbook: {
      open: 'Handbook',
      kicker: 'Liber Lanistae',
      title: 'Manager’s Handbook',
      subtitle: 'As told by Cassius · the rules of the ludus',
      close: 'Close',
      rulesTab: 'Rules',
      storyTab: 'Story so far',
      noStory: 'Nothing worth writing down has happened yet.',
      replay: 'Reread',
      legendTab: 'Legend wall',
      noLegend:
        'The wall is still bare. When the first season ends, your best fighter goes up here.',
      legendLine: 'Season {season} · grade {rating}',
      chapter: {
        '1': 'Season 1 · The run-down yard',
        '2': 'Season 2 · The Red Eagle’s revenge',
        '3': 'Season 3 · A letter from the capital',
        tips: 'Words from Cassius',
      },
      sections: {
        loop: {
          title: 'A thirty-day season',
          body: 'Each day, check today’s bouts: fight the ones you’re invited to, or host one yourself, then end the day. At day’s end the fighters eat, facilities take their upkeep, the wounded heal, something occasionally happens, and the market restocks. A weekly bout every 7 days, the monthly championship on day 15, the invitational on day 25, the finale on day 30.',
        },
        matches: {
          title: 'Invitations and gates',
          body: 'Win an invited bout and the city pays the purse; lose and it costs nothing. Higher tiers pay more but need influence, prestige or social rank to enter. Opponents’ strength is half the tier and half your own squad — so the stronger your fighters, the more you win.',
        },
        hosting: {
          title: 'Hosting and the crowd',
          body: 'You can host one show a day: pay the hosting fee, set the ticket price, keep the gate share, but no purse. Attendance depends on your fanbase, its satisfaction and the fame of the fighters. The fanbase grows with wins and exciting bouts; its cap is set by the arena’s level. With a small fanbase, hosting doesn’t pay.',
        },
        training: {
          title: 'Training',
          body: 'A training hall gives you daily training slots (one per level). In a fighter’s record, train an attribute (+1) or the main weapon (+2); each step costs more and birth sets the cap. Whoever trains can’t fight that day.',
        },
        injury: {
          title: 'Wounds and death',
          body: 'Drop below a third of your HP and you’re wounded: a few days of rest before fighting again — an infirmary shortens it. Killed is killed: when the death notice arrives you can pay for a funeral (a little gold, and the crowd remembers) or dispose of the body quickly.',
        },
        food: {
          title: 'Food',
          body: 'Every fighter eats two units of supplies a day, and some facilities consume them too. Supplies come from exactly two places: an estate (buy land, it produces daily) and expeditions (send people out, they bring some back). When the stores are empty, the ludus buys at 5 gold a unit.',
        },
        debt: {
          title: 'Debt and bankruptcy',
          body: 'When there isn’t enough gold to buy food, the ludus borrows from the moneylender: 8% a day, compounding. You must repay within 15 days of the first loan, and borrowing again doesn’t extend it. Fail, and the ludus is no longer yours — the only way to lose this game.',
        },
        roster: {
          title: 'Buying and letting go',
          body: 'The market shows four fighters a day at fixed prices; the ship’s cargo is a 300-gold blind draw — better value on average, pure luck each time. Beds are limited: selling to the broker, listing on the market and retiring all free one. Raids sometimes bring back captives.',
        },
        economy: {
          title: 'Where the money comes from and goes',
          body: 'Income: purses, your own gate, expeditions, the brothel (if built). Costs: upkeep, buying fighters, training, hosting fees, emergency food, interest. Money is tight at first — fill the roster and fight street bouts. Once the fanbase grows, spend on facilities, training and better fighters.',
        },
        season: {
          title: 'Seasons and the legend wall',
          body: 'A season is thirty days. Ending day 30 closes it: you are graded on the prestige earned that season (F to S), your best living fighter goes up on the legend wall, and you pick one reward — a grant, a favour or a master trainer — that grows with the grade. Next season the city’s games are bigger: tougher opponents and fatter purses, while prestige and entry gates stay the same. The first three seasons each tell a story.',
        },
      },
    },
  },
  de: {
    training: {
      title: 'Training',
      noHall:
        'Noch keine Übungshalle. Bau eine im Ludus ({cost} Gold), dann kannst du hier trainieren.',
      slots: 'Plätze heute {left} / {total}',
      trainedToday: 'Trainiert heute — kämpft nicht.',
      weapon: 'Hauptwaffe · {name}',
      hint: 'Attribute +{attr} pro Einheit, Hauptwaffe +{prof}. Jede Stufe kostet mehr; wie weit es geht, bestimmt die Herkunft.',
      capped: 'Max',
      btn: 'Trainieren',
      cap: 'Limit {n}',
    },
    tale: {
      speakers: {
        cassius: 'Cassius',
        rufus: 'Rufus',
        valeria: 'Valeria',
        aulus: 'Aulus',
        narrator: '',
      },
      roles: {
        cassius: 'Alter Lehrmeister',
        rufus: 'Herr der Schule vom Roten Adler',
        valeria: 'Gladiatorin im Ruhestand',
        aulus: 'Spielebeamter aus der Hauptstadt',
        narrator: '',
      },
      kind: {
        tale: 'Geschichte',
        tip: 'Ein Wort von Cassius',
      },
      next: 'Weiter',
      done: 'Verstanden',
      skip: 'Überspringen',
      reward: 'Erhalten: Einfluss +{n}',
      rewardGold: 'Erhalten: Gold +{n}',
      go: {
        market: 'Zum Markt',
        training: 'Zum Ludus',
      },
      beats: {
        prologue: {
          l1: 'Du bist also der neue Herr? …Ich bin Cassius, Lehrmeister dieses Hofs. Als der alte Herr ging, liefen alle davon. Ich blieb.',
          l2: 'Lass dich nicht vom Zustand täuschen. Vor zwanzig Jahren hat hier einer vierzig Kämpfe in Folge gewonnen. Damals waren die Ränge voll.',
          l3: 'Rufus von der Schule vom Roten Adler, drüben am anderen Ufer, hat schon nach dem Preis gefragt. Er sagt, wenn du diese Saison nicht überstehst, nimmt er das Land zum halben Preis.',
          l4: 'Soll er warten. Geh zuerst auf den Markt und such dir jemanden, der kämpfen kann — den Rest bringe ich dir Stück für Stück bei.',
        },
        firstWin: {
          l1: 'Zum ersten Mal rief jemand auf den Rängen den Namen dieser Schule. Nicht laut — aber er rief.',
          l2: 'Sieg ist Sieg. Heute Abend eine Extraschüssel Fleisch für ihn. …Und morgen gewinnen wir wieder.',
          l3: '(Eine kurze Notiz) Ich höre, ihr habt einen Gassenkampf gewonnen. Glückwunsch. Die Fegeknechte des Roten Adlers haben solche auch schon gewonnen.',
        },
        firstWeekly: {
          l1: 'Der Wochenkampf ist da. Volle Ränge — nicht die Bänke der Nachbarn.',
          l2: 'Für einen Wochenkampf brauchst du Einfluss, und du schickst zwei auf einmal. Einer allein, wie gut er auch ist, hält keine zwei Schwerter auf.',
          l3: 'Na, der neue Herr. Der Sand am Wochenende hat Blut gesehen — lass deine Leute dir dort keine Schande machen.',
        },
        firstDeath: {
          l1: '…Ich habe viele begraben. Ich kenne jeden Namen. Diesen werde ich auch behalten.',
          l2: 'Der Sand gibt niemanden zurück. Prüf das nächste Mal die Stärke des Gegners, und lass Halbgeheilte nicht antreten.',
        },
        debt: {
          l1: 'Ich höre, du warst beim Geldverleiher? Acht Prozent am Tag — das fließt schneller als Blut im Sand.',
          l2: 'Mein Angebot steht: diesen Ludus und deine Schulden dazu. Ich nehme beides.',
          l3: 'Hör nicht auf ihn. Die Frist zählt ab dem ersten Kredit — neues Leihen schiebt sie nicht hinaus. Verkauf jemanden, gib weniger aus, bring die Vorräte in Ordnung. Den Ludus verlieren wir nicht.',
        },
        status3: {
          l1: 'Ein Bote des Senats bringt eine Schriftrolle: Auf der Liste der Monatsmeisterschaft steht jetzt dein Name. Mit ihr kommt das Wohlwollen einiger Senatoren.',
          l2: '…Interessant. Wir sehen uns bei der Monatsmeisterschaft. Ich schicke meine besten drei.',
          l3: 'Dreierteams. Ab heute brauchst du drei Männer, auf die du dich verlassen kannst, nicht einen.',
        },
        monthly: {
          l1: 'Die Monatsmeisterschaft läuft. Dreierteams, die ganze Stadt schaut zu. Stehst du auf der Liste, geh hin. Wenn nicht, merk sie dir — nächsten Monat kommt sie wieder.',
          l2: 'Die Leute vom Roten Adler wärmen sich schon auf. Komm oder lass es — ich gewinne so oder so.',
        },
        finaleEve: {
          l1: 'Das Saisonfinale steht bevor. Keine Hürden — jeder darf antreten, und drüben stehen die Härtesten der Saison. Die ganze Stadt wird zusehen.',
          l2: 'Rufus hat im Wetthaus ein Vermögen gesetzt — darauf, dass deine Leute am Ende nicht mehr stehen.',
          l3: 'Nimm deine besten drei, lass die Verwundeten daheim. Lass sie heute Nacht gut schlafen.',
        },
        endingWon: {
          l1: 'Als das letzte Horn des Finales verklang, rief die ganze Arena den Namen dieser Schule.',
          l2: '…Ich ziehe mein Angebot zurück. Nächste Saison ist der Rote Adler bereit.',
          l3: 'Zwanzig Jahre — und wieder ein neuer Name für diese Wände. …Gut gemacht, Herr.',
        },
        endingLost: {
          l1: 'Als die Menge vom Finale nach Hause ging, rief niemand den Namen dieser Schule.',
          l2: 'Ich hab’s dir gesagt. Trotzdem — du hast eine ganze Saison durchgehalten. Länger als gedacht.',
          l3: 'Der Ludus steht noch, und wir auch. Morgen beginnt eine neue Saison.',
        },
        tipInjury: {
          l1: 'Jemand ist verletzt. Verwundete ruhen ein paar Tage und können erst kämpfen, wenn sie geheilt sind — bei der Aufstellung tauchen sie nicht auf.',
          l2: 'Eine Krankenstube beschleunigt das: Stufe eins spart einen Tag, Stufe zwei bedeutet nur einen Tag Bettruhe. Und schick keinen Halbtoten immer wieder in den Sand — tot ist tot.',
        },
        tipGates: {
          l1: 'Siehst du die Karten mit „benötigt 30 Einfluss“ oder „benötigt Stand 3“? Die großen Kämpfe haben alle Hürden.',
          l2: 'Ansehen kommt durch Siege — je größer der Kampf, desto mehr — und genug davon hebt deinen Stand. Einfluss wächst jeden Tag ein wenig. Eine Karte, die du nicht nehmen kannst, sagt dir, was fehlt.',
        },
        tipFood: {
          l1: 'Die Vorräte sind fast leer. Am Tag, an dem sie ausgehen, kauft der Ludus zu fünf Gold das Stück — Wucher. Reicht auch das Gold nicht, wird geliehen.',
          l2: 'Land vor der Stadt (ein Gut) ist die sichere Lösung. Oder schick ein paar Leute auf einen Feldzug: Draußen essen sie nicht von deinen Vorräten und bringen welche mit.',
        },
        tipTraining: {
          l1: 'Die Übungshalle steht. Öffne die Akte eines Kämpfers und wähle, was er trainiert: +1 auf ein Attribut oder +2 auf die Hauptwaffe.',
          l2: 'Die Stufe der Halle bestimmt, wie viele pro Tag trainieren können, und wer trainiert, kämpft an dem Tag nicht. Jede Stufe kostet mehr, und die Herkunft setzt die Grenze — doch ein gewöhnlicher Kämpfer, voll ausgebildet, kann es mit einem begabten aufnehmen.',
        },
        tipAudience: {
          l1: 'Die Einnahmen deiner eigenen Vorstellungen hängen an deinem Publikum. Es wächst mit Siegen und guten Kämpfen; es schrumpft, wenn du verlierst oder langweilst.',
          l2: 'Anfangs lohnt sich das Ausrichten kaum. Ist das Publikum gewachsen, wird es die größte Einnahme des Ludus. Ist es am Limit, ist es Zeit, die Arena zu vergrößern.',
        },
        tipBeds: {
          l1: 'Alle Betten sind belegt. Wer neu dazukommen soll, für den muss einer gehen.',
          l2: 'Der Händler zahlt sofort, aber schlecht; der Markt zahlt besser, braucht aber Zeit; der Ruhestand bringt nichts, macht das Bett aber sofort frei. Die Unterkunft lässt sich auch ausbauen.',
        },
        s2Open: {
          l1: 'Eine neue Saison beginnt. In der Stadt heißt es: größere Spiele, dickere Preisgelder — und härtere Gegner.',
          l2: 'Ich habe über die letzte Saison Buch geführt, Zeile für Zeile. Der Rote Adler hat jetzt einen neuen Gönner, mit genug Gold, um den Sand zu pflastern.',
          l3: 'Deine Kämpfer werde ich einen nach dem anderen vor der ganzen Stadt in die Knie zwingen.',
          l4: 'Er hat einen Geldgeber gefunden. Die Gegner werden härter als letztes Jahr — also müssen unsere es auch werden. Trainieren, aufstocken, nicht nachlassen.',
        },
        s2Valeria: {
          l1: 'Am Nachmittag betritt eine Frau im Umhang den Hof, einen alten Bogen an der Hüfte. Cassius fällt das Holzschwert aus der Hand.',
          l2: 'Du lebst ja noch, Alter. … Die, die vor zwanzig Jahren auf diesem Sand vierzig Kämpfe in Folge gewann — das war ich.',
          l3: 'Valeria. Die ganze Stadt hat dich verabschiedet, als du aufgehört hast, und seitdem hat dich niemand mehr gesehen.',
          l4: 'Ich habe einen Getreidehändler geheiratet. Er ist tot, das Geld nicht. Rufus will diesen Hof schlucken, höre ich — nicht mit mir.',
          l5: 'Nimm das Gold und kauf ein paar Leute, die eine Klinge halten können. Lass es mich nicht bereuen.',
        },
        s2Scheme: {
          l1: 'Im Spielhaus gehört: Rufus hat den Schreiber der Spiele bestochen, damit er deine Gegnerlisten mit seinen härtesten Leuten füllt.',
          l2: 'Beweise? … Der Sand entscheidet, Lanista. Für Gejammer zahlt niemand Preisgeld.',
          l3: 'Lies die Namen auf der Karte, bevor du antrittst. Was du nicht gewinnen kannst, lässt du aus, oder du wartest, bis deine Leute trainiert sind. Setz keine Leben auf sein Spiel.',
        },
        s2FinaleEve: {
          l1: 'Rufus hat alles, was der Rote Adler besitzt, auf das morgige Finale gesetzt. Gewinnst du, redet in dieser Stadt niemand mehr davon, den Hof zum halben Preis zu kaufen.',
          l2: 'Nimm deine besten drei. Die Verwundeten bleiben hier.',
          l3: '… Genau das habe ich am Abend vor Valerias letztem Kampf gesagt.',
        },
        s2EndingWon: {
          l1: 'Das Banner des Roten Adlers fällt im Sand des Finales. Noch in derselben Nacht zieht Rufus’ Gönner sein Geld ab.',
          l2: '… Gut. Ich gebe mich geschlagen. Diese Stadt gehört dir — zumindest in dieser Saison.',
          l3: 'Zwanzig Jahre, und ich höre die Ränge wieder den Namen dieses Hofs rufen. Lauter als bei meinen eigenen Siegen.',
          l4: 'Noch ein Name für die Wand. Nächste Saison … soll jemand aus der Hauptstadt kommen.',
        },
        s2EndingLost: {
          l1: 'Das Finale endet mit einer Ehrenrunde des Roten Adlers; die Ränge rufen ihren Namen.',
          l2: 'Siehst du? Gönner ist Gönner. Wem dieser Hof nächstes Jahr gehört — wir werden sehen.',
          l3: 'An einer Niederlage ist noch keiner gestorben. Ich habe verloren und bin wieder aufgestanden. Mein Geld bleibt.',
          l4: 'Der Hof steht noch. Nächste Saison soll jemand aus der Hauptstadt kommen — das ist die eigentliche Chance.',
        },
        s3Open: {
          l1: 'Ein Brief mit dem Siegel der Hauptstadt erreicht die Stadt: Die Festspiele des Kaisers holen Kämpfer aus allen Städten, und der Spielebeamte Aulus ist unterwegs.',
          l2: 'Das große Amphitheater der Hauptstadt … ich stand mein Leben lang nur vor seinem Tor. Mach dir in dieser Saison einen Namen, und deine Leute könnten hineingehen.',
          l3: 'Die Hauptstadt achtet auf zwei Dinge: Siegen, und schön siegen. Publikum und Ruf sind jetzt dein Kapital.',
        },
        s3Aulus: {
          l1: 'Der Spielebeamte Aulus kommt. Er meidet die Ehrenloge und setzt sich auf die einfachste Steinstufe.',
          l2: 'Ich habe deine Leute dreimal gesehen. Nicht schlecht. Aber die Hauptstadt will kein ‚nicht schlecht‘ — sie will das, was fünfzigtausend Menschen aufstehen lässt.',
          l3: 'Ich habe ein paar Gefälligkeiten von Senatoren gut. Eine leihe ich dir. Bring damit deinen Namen in größere Spiele.',
          l4: 'Er wählt Kämpfer aus. Und dich auch.',
          l5: 'Beim Finale der Saison sitze ich in der ersten Reihe. Lass mich nicht umsonst gekommen sein.',
        },
        s3Rufus: {
          l1: '… Schau mich nicht so an. Ich bin nicht hier, um Ärger zu machen.',
          l2: 'Die Hauptstadt ist da. Wie hart unsere beiden Häuser hier auch kämpfen, für die sind wir beide Höfe vom Land. Diesen Monat kannst du meinen Übungsplatz nutzen, wie du willst.',
          l3: 'Sogar Rufus kann nachgeben. Ich habe lange genug gelebt, um alles zu sehen.',
          l4: 'Dank mir nicht. Blamierst du dich in der Hauptstadt, blamierst du die ganze Stadt.',
        },
        s3FinaleEve: {
          l1: 'Morgen sitze ich in der ersten Reihe. Gewinnst du, steht dein Name bei den Festspielen des Kaisers.',
          l2: 'Ich habe alles, was ich besitze, auf dich gesetzt. … Scherz. Die Hälfte.',
          l3: 'Geh schlafen, Herr. Nach morgen gehört dieser Hof nicht mehr nur der Stadt.',
        },
        s3EndingWon: {
          l1: 'Der letzte Schlag fällt, und die ganzen Ränge stehen auf einmal. In der ersten Reihe steht auch Aulus.',
          l2: 'Bei den Festspielen des Kaisers gibt es einen Platz für deinen Hof. Er wird sich diesen Namen merken.',
          l3: '… Verdammt. Ich freue mich wirklich für dich. Sag’s keinem.',
          l4: 'Vor zwanzig Jahren dachte ich, dieser Hof sei am Ende. … Danke, Herr.',
          l5: 'Hier ruht die Geschichte. Der Hof bleibt offen, die Saisons kommen weiter — und an der Wand der Legenden ist noch viel Platz.',
        },
        s3EndingLost: {
          l1: 'Das Finale ist vorbei. In der ersten Reihe klappt Aulus seine Wachstafel zu.',
          l2: 'Nicht du, nicht dieses Jahr. Aber ich habe mir diesen Hof notiert — die Hauptstadt braucht jedes Jahr Kämpfer.',
          l3: 'He. Kämpfst du nächstes Jahr oder nicht? Ich hasse Rivalen, die schmollen.',
          l4: 'Drei Saisons, und der Hof steht, unsere Leute stehen, und es hängen Namen an der Wand. Mehr, als ich je erwartet hätte.',
          l5: 'Hier ruht die Geschichte. Der Hof bleibt offen, die Saisons kommen weiter — und an der Wand der Legenden ist noch viel Platz.',
        },
        tipSeason: {
          l1: 'Die Saison ist fast vorbei. Wenn du Tag dreißig beendest, bewertet der Senat das Ansehen, das du in dieser Saison verdient hast, von F bis S.',
          l2: 'Je besser die Note, desto reicher die Belohnung: ein Zuschuss, eine Gefälligkeit oder ein Meistertrainer — wähle eins. Dein bester Kämpfer kommt an die Wand der Legenden. Nächste Saison sind die Gegner härter und die Preisgelder dicker.',
        },
      },
    },
    season: {
      kicker: 'Finis Temporis',
      title: 'Saison {n} ist vorbei',
      subtitle: 'Das Urteil des Senats',
      ratingLabel: 'Saisonnote',
      ratings: {
        F: 'Sang- und klanglos',
        D: 'Ein Name macht die Runde',
        C: 'Eingeweihter',
        B: 'Stadtgröße',
        A: 'König der Arena',
        S: 'Unsterblich',
      },
      stats: {
        prestige: 'Ansehen verdient',
        fights: 'Kämpfe',
        wins: 'Siege',
        purse: 'Einnahmen',
        fallen: 'Gefallen',
        finale: 'Finale',
      },
      finale: {
        won: 'Gewonnen',
        lost: 'Verloren',
        none: 'Nicht angetreten',
      },
      wall: 'An die Wand der Legenden',
      wallNone: 'In dieser Saison hat sich niemand einen Platz an der Wand verdient.',
      record: '{wins} S / {fights} {fights|Kampf|Kämpfe}',
      boonsTitle: 'Saisonbelohnung · wähle eine',
      boons: {
        grant: {
          name: 'Zuschuss der Stadt',
          desc: 'Gold +{n}',
        },
        favor: {
          name: 'Gunst der Senatoren',
          desc: 'Einfluss +{n}',
        },
        drill: {
          name: 'Meistertrainer',
          desc: 'Hauptwaffe jedes Kämpfers +{n} (bis zur Grenze)',
        },
      },
      claim: 'Annehmen und nächste Saison beginnen',
      next: 'Saison {n}: größere Spiele in der Stadt — Gegnerstärke ×{p}, Preisgelder ×{g}.',
      stamp: 'Saisonansehen +{p} · Note {r}',
      stampNext: 'Noch {need} Ansehen bis {r}',
    },
    handbook: {
      open: 'Handbuch',
      kicker: 'Liber Lanistae',
      title: 'Handbuch des Lanista',
      subtitle: 'Nach Cassius · die Regeln des Ludus',
      close: 'Schließen',
      rulesTab: 'Regeln',
      storyTab: 'Bisher',
      noStory: 'Noch ist nichts geschehen, das man aufschreiben müsste.',
      replay: 'Nochmals lesen',
      legendTab: 'Wand der Legenden',
      noLegend:
        'Die Wand ist noch leer. Wenn die erste Saison endet, kommt dein bester Kämpfer hierher.',
      legendLine: 'Saison {season} · Note {rating}',
      chapter: {
        '1': 'Saison 1 · Der heruntergekommene Hof',
        '2': 'Saison 2 · Die Rache des Roten Adlers',
        '3': 'Saison 3 · Ein Brief aus der Hauptstadt',
        tips: 'Worte von Cassius',
      },
      sections: {
        loop: {
          title: 'Eine Saison von dreißig Tagen',
          body: 'Schau jeden Tag ins heutige Programm: Kämpfe, zu denen du eingeladen bist, oder eine eigene Vorstellung, dann den Tag beenden. Am Tagesende essen die Kämpfer, die Anlagen kosten Unterhalt, Verwundete heilen, manchmal passiert etwas, und der Markt füllt sich neu. Alle 7 Tage ein Wochenkampf, an Tag 15 die Monatsmeisterschaft, an Tag 25 das Einladungsturnier, an Tag 30 das Finale.',
        },
        matches: {
          title: 'Einladungen und Hürden',
          body: 'Gewinnst du einen Kampf, zu dem du eingeladen bist, zahlt die Stadt das Preisgeld; verlierst du, kostet es nichts. Höhere Stufen zahlen mehr, verlangen aber Einfluss, Ansehen oder Stand. Die Stärke der Gegner hängt halb an der Stufe, halb an deiner Aufstellung — je stärker deine Kämpfer, desto öfter gewinnst du.',
        },
        hosting: {
          title: 'Ausrichten und Publikum',
          body: 'Du kannst eine Vorstellung am Tag ausrichten: Ausrichtungskosten zahlen, Preis festlegen, den Ticketanteil behalten — aber kein Preisgeld. Wie viele kommen, hängt an Publikum, Zufriedenheit und dem Ruhm der Kämpfer. Das Publikum wächst mit Siegen und spannenden Kämpfen; das Limit bestimmt die Arena-Stufe. Mit kleinem Publikum lohnt es sich nicht.',
        },
        training: {
          title: 'Training',
          body: 'Eine Übungshalle gibt dir tägliche Trainingsplätze (einen pro Stufe). In der Kämpferakte trainierst du ein Attribut (+1) oder die Hauptwaffe (+2); jede Stufe kostet mehr, die Herkunft setzt die Grenze. Wer trainiert, kämpft an dem Tag nicht.',
        },
        injury: {
          title: 'Wunden und Tod',
          body: 'Unter einem Drittel der HP bist du verwundet: einige Tage Ruhe, bevor du wieder kämpfst — eine Krankenstube verkürzt das. Tot ist tot: Wenn die Todesnachricht kommt, kannst du eine Bestattung bezahlen (etwas Gold, und das Publikum vergisst es nicht) oder den Leichnam schnell beseitigen.',
        },
        food: {
          title: 'Vorräte',
          body: 'Jeder Kämpfer isst zwei Einheiten Vorräte am Tag, manche Anlagen verbrauchen auch welche. Vorräte kommen nur aus zwei Quellen: einem Gut (Land kaufen, es liefert täglich) und Feldzügen (Leute hinausschicken, sie bringen welche mit). Sind die Lager leer, kauft der Ludus zu 5 Gold das Stück.',
        },
        debt: {
          title: 'Schulden und Bankrott',
          body: 'Reicht das Gold nicht für die Vorräte, leiht der Ludus beim Geldverleiher: 8 % am Tag, mit Zinseszins. Binnen 15 Tagen ab dem ersten Kredit musst du zurückzahlen, neues Leihen verlängert nicht. Schaffst du es nicht, gehört der Ludus nicht mehr dir — die einzige Art, dieses Spiel zu verlieren.',
        },
        roster: {
          title: 'Kaufen und gehen lassen',
          body: 'Der Markt zeigt täglich vier Kämpfer zu festen Preisen; die Schiffsladung ist ein Blindkauf für 300 Gold — im Schnitt günstiger, aber reines Glück. Betten sind begrenzt: Händler, Marktangebot und Ruhestand machen eines frei. Raubzüge bringen manchmal Gefangene mit.',
        },
        economy: {
          title: 'Woher das Geld kommt und wohin es geht',
          body: 'Einnahmen: Preisgelder, eigene Ticketeinnahmen, Feldzüge, das Freudenhaus (falls gebaut). Ausgaben: Unterhalt, Kämpferkauf, Training, Ausrichtungskosten, Notkäufe von Vorräten, Zinsen. Anfangs ist das Geld knapp — fülle die Reihen und kämpfe Gassenkämpfe. Wächst das Publikum, gib es für Anlagen, Training und bessere Kämpfer aus.',
        },
        season: {
          title: 'Saisons und die Wand der Legenden',
          body: 'Eine Saison dauert dreißig Tage. Mit dem Ende von Tag 30 schließt sie: Du wirst nach dem in dieser Saison verdienten Ansehen benotet (F bis S), dein bester lebender Kämpfer kommt an die Wand der Legenden, und du wählst eine Belohnung — Zuschuss, Gunst oder Meistertrainer —, die mit der Note wächst. In der nächsten Saison sind die Spiele größer: härtere Gegner und dickere Preisgelder, während Ansehen und Hürden gleich bleiben. Die ersten drei Saisons erzählen je eine Geschichte.',
        },
      },
    },
  },
})
