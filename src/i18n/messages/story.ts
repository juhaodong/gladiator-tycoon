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
        narrator: '',
      },
      roles: {
        cassius: '老教头',
        rufus: '红鹰学校的经理',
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
      },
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
        narrator: '',
      },
      roles: {
        cassius: 'Old trainer',
        rufus: 'Master of the Red Eagle school',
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
      },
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
        narrator: '',
      },
      roles: {
        cassius: 'Alter Lehrmeister',
        rufus: 'Herr der Schule vom Roten Adler',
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
      },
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
      },
    },
  },
})
