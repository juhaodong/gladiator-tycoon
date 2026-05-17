// 5 段叙事文本，纯文字不影响战斗。详见 docs/01-fighter-system.md §5。
// 拼接：
//   HE 曾经是一个 {天赋} 的 {文化}{职业.name} {职业.describe}
//   HE 在小时候 {childHood.describe}{adultHood.describe}{reason.describe}{chase.describe}

export interface StoryFragment {
  name: string
  describe: string
}

export const PROFESSIONS: readonly StoryFragment[] = [
  { name: '士兵', describe: '在军团里度过了十二年。' },
  { name: '海员', describe: '曾随商船游历地中海各国港口。' },
  { name: '奴隶', describe: '从未尝过自由的滋味。' },
  { name: '贵族子弟', describe: '生于显赫家族，却挥金如土。' },
  { name: '铁匠', describe: '锻打三千次的手最稳。' },
  { name: '猎人', describe: '熟悉每一种野兽的脚步声。' },
  { name: '雇佣兵', describe: '只为出价最高的雇主作战。' },
  { name: '盗匪', describe: '靠抢劫沿途商队为生。' },
  { name: '游医', describe: '走南闯北，行医治病。' },
  { name: '渔夫', describe: '一辈子未离开过家乡海岸。' },
  { name: '吟游诗人', describe: '弹唱着英雄们的传说。' },
  { name: '神官', describe: '在某座古庙里事奉过神明。' },
  { name: '马夫', describe: '懂得每一匹马的脾气。' },
  { name: '剑斗师', describe: '在地下竞技场打过千场。' },
  { name: '农夫', describe: '世世代代守着同一块田。' },
  { name: '工头', describe: '指挥过百名石匠修建神殿。' },
  { name: '逃亡者', describe: '背负命案逃离家乡。' },
  { name: '宫廷护卫', describe: '执掌过君王侧门的钥匙。' },
  { name: '商队脚夫', describe: '十年间穿越了三十次沙漠。' },
  { name: '送葬人', describe: '送走过无数人最后一程。' },
]

export const CHILD_HOODS: readonly StoryFragment[] = [
  { name: '独立', describe: '父母早亡，靠自己长大。' },
  { name: '天才', describe: '展现出远超同龄人的悟性。' },
  { name: '流离', describe: '随家人在战火中辗转多地。' },
  { name: '宠爱', describe: '被全家人捧在手心里。' },
  { name: '严厉', describe: '在父亲的鞭子下学会了沉默。' },
  { name: '街头', describe: '在罗马的街道上摸爬滚打。' },
  { name: '田野', describe: '在田垄间和牲畜一起长大。' },
  { name: '寺院', describe: '被送进寺院学习经文与剑术。' },
  { name: '军营', describe: '在父亲的军营里耳濡目染。' },
  { name: '海岸', describe: '听惯了海浪和水手的故事。' },
  { name: '孤儿院', describe: '在修道院的孤儿院里熬过冬天。' },
  { name: '密林', describe: '在森林里学会了与野兽相处。' },
  { name: '高墙之内', describe: '不曾踏出过家族的高墙一步。' },
  { name: '马背', describe: '在马背上度过大半童年。' },
  { name: '逃难', describe: '在战乱中一路向南逃命。' },
  { name: '宫廷', describe: '在宫廷宴会与阴谋间成长。' },
  { name: '集市', describe: '在集市的吆喝声中长大。' },
  { name: '荒原', describe: '在无人的荒原放养羊群。' },
  { name: '工坊', describe: '在叔父的工坊里挥汗如雨。' },
  { name: '边境', describe: '在边境哨所听惯了号角。' },
]

export const ADULT_HOODS: readonly StoryFragment[] = [
  { name: '征战', describe: '成年后随军征战四方。' },
  { name: '游历', describe: '走遍了已知世界的每个角落。' },
  { name: '隐忍', describe: '默默承受了不公的命运。' },
  { name: '挥霍', describe: '挥霍着年轻时换来的金币。' },
  { name: '苦学', describe: '夜以继日钻研武艺与兵法。' },
  { name: '断臂', describe: '在一次失败的搏斗中失去了挚友。' },
  { name: '复仇', describe: '亲手了断了害父之人。' },
  { name: '逃命', describe: '一次又一次从死神手下逃脱。' },
  { name: '荒废', describe: '酗酒沉沦了好几年。' },
  { name: '苦修', describe: '在山林间苦修剑道。' },
  { name: '组队', describe: '与一群亡命之徒并肩作战。' },
  { name: '背叛', describe: '被最信任的同伴出卖。' },
  { name: '荣耀', describe: '在战场上立下赫赫战功。' },
  { name: '奴役', describe: '被卖到矿山服了十年苦役。' },
  { name: '远航', describe: '随船队远航至传说中的尽头。' },
  { name: '隐居', describe: '隐居山林十载磨剑。' },
  { name: '战俘', describe: '被俘虏后辗转流落异邦。' },
  { name: '失意', describe: '在一场政治失败后被流放。' },
  { name: '崛起', describe: '从无名小卒一步步登上高位。' },
  { name: '坠落', describe: '从云端一夜跌入泥潭。' },
]

export const REASONS: readonly StoryFragment[] = [
  { name: '复仇', describe: '为了亲手了断仇人。' },
  { name: '自由', describe: '为了挣脱身上的枷锁。' },
  { name: '荣耀', describe: '为了在罗马留下名字。' },
  { name: '金钱', describe: '为了换一份足以养老的金币。' },
  { name: '债务', describe: '为了还清家中的债。' },
  { name: '誓言', describe: '为了一个无法忘却的誓言。' },
  { name: '逼迫', describe: '别无他路才走进了沙地。' },
  { name: '赎罪', describe: '想用鲜血洗清过往的罪。' },
  { name: '寻人', describe: '为了在角斗场找到失散的亲人。' },
  { name: '挑战', describe: '只想看看自己究竟能走多远。' },
  { name: '使命', describe: '受某位神祇的启示而来。' },
  { name: '逃避', describe: '为了逃离一段不愿提起的过去。' },
  { name: '忠诚', describe: '为了报答主人的一饭之恩。' },
  { name: '怒火', describe: '满腔无处宣泄的怒火。' },
  { name: '保护', describe: '为了远方家人能多一口饱饭。' },
  { name: '证明', describe: '为了向那些瞧不起自己的人证明什么。' },
  { name: '空虚', describe: '日子已没别的滋味，只剩血腥。' },
  { name: '宗教', describe: '相信沙场上死去能得永生。' },
  { name: '赌注', describe: '一时冲动签下了卖身契。' },
  { name: '好奇', describe: '想知道临死时人会想些什么。' },
]

export const CHASES: readonly StoryFragment[] = [
  { name: '自由', describe: '终有一日要彻底自由。' },
  { name: '复仇', describe: '不见仇人尸首誓不罢休。' },
  { name: '家人', describe: '心心念念远方那几个人。' },
  { name: '荣耀', describe: '要让自己的名字被吟游诗人传唱。' },
  { name: '财富', describe: '想要堆满黄金的箱子。' },
  { name: '宁静', describe: '只想最终回到一片安静的田园。' },
  { name: '永生', describe: '想让自己成为传说。' },
  { name: '真相', describe: '想知道命运为何如此安排。' },
  { name: '救赎', describe: '在死前洗清过去的罪孽。' },
  { name: '强大', describe: '要成为这片土地上最强的那一个。' },
  { name: '安宁', describe: '想让心中的鼓声停下。' },
  { name: '完美', describe: '想打出一场没有缺憾的胜仗。' },
  { name: '解脱', describe: '只想体面地死在沙地上。' },
  { name: '回家', describe: '要带着金币回到故乡。' },
  { name: '挚友', describe: '想为死去的同伴讨个说法。' },
  { name: '神意', describe: '想用胜仗回应神明的低语。' },
  { name: '皇冠', describe: '要从角斗士成为城邦的座上宾。' },
  { name: '土地', describe: '想用奖金买回祖辈失去的田。' },
  { name: '宽恕', describe: '盼望某个人能原谅自己。' },
  { name: '答案', describe: '只想知道这一切究竟值不值得。' },
]
