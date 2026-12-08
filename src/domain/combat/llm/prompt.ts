// LLM Strategist 的 system / user prompt 构造器。
// system 在一场战斗开局构造一次（命中 prompt cache），user 每 turn 重新构造。
// 详见 docs/08-llm-agent-system.md §4。

import { getCulture } from '../../../data/cultures'
import type { TacticId } from '../../../data/tactics'
import { WEAPONS } from '../../../data/weapons'
import type { Fighter } from '../../../models/Fighter'
import { chebyshev } from '../grid'
import { loadoutOf, shieldUp } from '../loadout'
import type { BattleConfig, FighterBattleState, GameAction, TurnDecisionInput } from '../types'

export interface AliasMap {
  // 短名 → fighter.id，便于 LLM 引用
  byAlias: Map<string, string>
  byId: Map<string, string>
}

export function buildAliasMap(
  self: FighterBattleState,
  others: readonly FighterBattleState[],
): AliasMap {
  const byAlias = new Map<string, string>()
  const byId = new Map<string, string>()
  byAlias.set('SELF', self.id)
  byId.set(self.id, 'SELF')
  let allyN = 1
  let enemyN = 1
  for (const o of others) {
    const alias = o.side === self.side ? `A${allyN++}` : `E${enemyN++}`
    byAlias.set(alias, o.id)
    byId.set(o.id, alias)
  }
  return { byAlias, byId }
}

export interface SystemPromptOpts {
  /** reasoning 的输出语言（如 'English'）；缺省 = 中文。提示词本身始终是中文 */
  replyLanguage?: string
  /** 主人战前下的军令（docs/02 §9.1）；缺 = 照常 */
  tactic?: TacticId
}

/** 军令写给 LLM 的那一句。死斗的「不许投降」引擎也会兜底驳回。 */
const TACTIC_BRIEF: Record<TacticId, string> = {
  standard: '照常打，自己拿主意。',
  deathmatch: '死斗：不许投降（你投降也不算数），打到一方倒下为止；放手进攻。',
  aggressive: '强攻：只管往前压、抢先出手，别轻易后退，血很少了才考虑认输。',
  defensive: '稳守：敌人没到跟前就原地等他上门，宁可少打一下也别冒进。',
  skirmish: '游斗：绕着打、拉开距离，能边退边打就别硬碰硬。',
  cautious: '见好就收：命比输赢要紧，血掉到一半左右、局面不利就投降。',
}

export function buildSystemPrompt(
  fighter: Fighter,
  cfg: BattleConfig,
  opts: SystemPromptOpts = {},
): string {
  const culture = getCulture(fighter.cultureName)
  const kit = loadoutOf(fighter.proficiencies, fighter.preferredWeapon)
  const w = WEAPONS[kit.main]
  const shield = kit.offhand !== undefined ? WEAPONS[kit.offhand] : undefined
  return `你正在扮演一名罗马时代的角斗士「${fighter.name}·${fighter.familyName}」，在 ${cfg.width}×${cfg.height} 方格竞技场中战斗。每 turn 由你决定下一步动作。

【你的身份】
- 文化：${culture.name}（${culture.flavor}）
- 出身：${fighter.profession.name} —— ${fighter.profession.describe}
- 童年：${fighter.childHood.describe}
- 成年：${fighter.adultHood.describe}
- 走上角斗士这条路的原因：${fighter.reason.describe}
- 你最深的追求：${fighter.chase.describe}
- 性格关键词：${fighter.talents.join('、')}

【你的属性】
- 体${fighter.properties[0]} 敏${fighter.properties[1]} 魅${fighter.properties[2]} 智${fighter.properties[3]} 直${fighter.properties[4]} 意${fighter.properties[5]}
- 已知技能：${fighter.skills.join('、')}
- 主武器：${w.name}（${w.grip === 'two' ? '双手' : '单手'}），射程 [${w.rear}, ${w.far}] 格，伤害 ${w.damage}，韧性 ${w.toughness}${w.count !== undefined ? `，初始弹药 ${w.count}` : ''}${
    shield
      ? `\n- 左臂：${shield.name}，耐久 ${shield.hp}，韧性 ${shield.toughness}。右手拿单手兵器时它替你挡刀；拿双手兵器时盾背在身后、不挡`
      : ''
  }

【场地骨架】
${cfg.width}×${cfg.height} 网格。坐标 (0,0) 在左上。蓝方布在左侧、红方在右侧。同一格只能有一个斗士。
对角距离与直线距离都按 Chebyshev：max(|Δx|, |Δy|)。

【行动协议】
每 turn 你会收到一段战况 JSON 描述，请输出**严格 JSON**：
{"action": <Action>, "reasoning": "你的战术意图（用第一人称、≤30 中文字符、贴合你的文化与性格）"}

合法 action 类型：
- 攻击：{"type":"attack","target":"<别名 例如 E1>"}
- 移动：{"type":"move","to":[x,y]}  （坐标须在战况给出的 reachable 列表里）
- 切换武器：{"type":"switch_weapon"}
- 休息：{"type":"rest"}
- 投降：{"type":"surrender"}
- 起身：{"type":"getup"}  （仅当你被 stun 时）
- 稳身：{"type":"reblance"}  （仅当你 skip 时）

【何时切武器】
- 当前距离不在主武器 [rear, far] 区间内，但副武器的射程能覆盖 — 果断换手
- 远程主武器弹药将尽（≤1）且副武器是近战 — 提前切，避免最后一击空挥
- 切换消耗 5 体力且该 turn 不能再做其他事；只在确实有收益时切
${
  opts.tactic && opts.tactic !== 'standard'
    ? `
【主人的军令】
${TACTIC_BRIEF[opts.tactic]}
`
    : ''
}
请用你的人设说话。${culture.name}人会${culture.flavor.split('、').join('、会')}。不要解释规则，不要复述战况，只给战术意图。${
    opts.replyLanguage
      ? `

【输出语言】
reasoning 字段必须用 ${opts.replyLanguage} 书写（≤ 20 个词），不要用中文。JSON 的 key 和 action 取值保持英文原样。`
      : ''
  }`
}

interface BuildUserOpts {
  recentEventsText?: string
}

export function buildUserMessage(
  input: TurnDecisionInput,
  reachableTiles: readonly { pos: readonly [number, number]; cost: number }[],
  aliases: AliasMap,
  opts: BuildUserOpts = {},
): string {
  const { self, allies, enemies, context } = input
  const w = self.weapon

  const enemyLines = enemies
    .filter((e) => e.alive && !e.surrendered)
    .map((e) => {
      const a = aliases.byId.get(e.id) ?? e.id
      const d = chebyshev(self.pos, e.pos)
      const inR = d >= w.rear && d <= w.far
      return `- ${a} 「${e.name}」 hp ${Math.round(e.hp)}/${e.maxHp} 位置 (${e.pos[0]},${e.pos[1]}) 武器 ${e.weapon.name} 距离 ${d} ${inR ? '【射程内】' : ''}`
    })
    .join('\n')

  const allyLines = allies
    .filter((a) => a.alive && !a.surrendered)
    .map((a) => {
      const al = aliases.byId.get(a.id) ?? a.id
      return `- ${al} 「${a.name}」 hp ${Math.round(a.hp)}/${a.maxHp} 位置 (${a.pos[0]},${a.pos[1]})`
    })
    .join('\n')

  // 给 LLM 看一个 ASCII 网格快照（缩略版本）
  const grid = renderAsciiGrid(self, allies, enemies, context.config)

  // reachable 列表给 LLM 选移动目标（最多 24 个）
  const reachable = reachableTiles
    .slice(0, 24)
    .map((t) => `(${t.pos[0]},${t.pos[1]}) cost ${t.cost}`)
    .join(' / ')

  // 把身上挂着的增减原样告诉 LLM —— 它得知道自己现在是不是被强化/削弱了
  const buffStr =
    self.modifiers.length > 0
      ? `buffs: ${self.modifiers
          .map((m) => {
            const parts: string[] = []
            if (m.props) parts.push(`属性${m.props > 0 ? '+' : ''}${m.props}`)
            if (m.move) parts.push(`移动${m.move > 0 ? '+' : ''}${m.move}`)
            if (m.damageMult && m.damageMult !== 1) parts.push(`伤害×${m.damageMult}`)
            return `${m.source}(${parts.join(' ') || '—'})`
          })
          .join(', ')}`
      : ''

  const stateLines: string[] = []
  if (self.stun) stateLines.push('！你被击倒（stun），本回合必须 getup')
  if (self.skip) stateLines.push('！你失衡（skip），本回合必须 reblance')
  if (self.st < 0) stateLines.push('！体力告罄，本回合必须 rest')

  return `【Turn ${context.turnCount + 1}（第 ${context.round} 回合）】

战场快照：
${grid}

你的状态：
- HP ${Math.round(self.hp)}/${self.maxHp}，体力 ${Math.round(self.st)}/${self.maxSt}
- 位置 (${self.pos[0]},${self.pos[1]})，combo ${self.combo}
- 当前武器：${w.name}（${w.grip === 'two' ? '双手' : '单手'}，射程 [${w.rear},${w.far}]，伤害 ${w.damage}${w.ammo !== undefined ? `，弹药 ${w.ammo}` : ''}）
- 盾：${
    !self.offhand
      ? '无'
      : (self.offhand.hp ?? 0) <= 0
        ? '已碎'
        : shieldUp(self)
          ? `举着，耐久 ${self.offhand.hp}`
          : `背在身后（手里是双手兵器），耐久 ${self.offhand.hp}`
  }
- 副武器：${
    self.secondWeapon
      ? `${self.secondWeapon.name}（射程 [${self.secondWeapon.rear},${self.secondWeapon.far}]，伤害 ${self.secondWeapon.damage}${self.secondWeapon.ammo !== undefined ? `，弹药 ${self.secondWeapon.ammo}` : ''}）— 可 switch_weapon 切换（消耗 5 体力且该 turn 不能再做其他动作）`
      : '无'
  }
- 本回合剩余移动力：${self.movePointsRemaining}
${buffStr ? '- ' + buffStr : ''}
${stateLines.join('\n')}

敌方：
${enemyLines || '（无）'}

友军：
${allyLines || '（无）'}

${opts.recentEventsText ? `最近事件：\n${opts.recentEventsText}\n` : ''}
你可以走的格子（最多列 24 个 / 实际所有合法格子由引擎校验）：
${reachable || '（无可达格）'}

请按行动协议输出 JSON。`
}

function renderAsciiGrid(
  self: FighterBattleState,
  allies: readonly FighterBattleState[],
  enemies: readonly FighterBattleState[],
  cfg: BattleConfig,
): string {
  // 为了 token 经济，最多渲染 20×14
  const w = Math.min(cfg.width, 20)
  const h = Math.min(cfg.height, 14)
  const grid: string[][] = []
  for (let y = 0; y < h; y++) {
    const row: string[] = []
    for (let x = 0; x < w; x++) row.push('·')
    grid.push(row)
  }
  function put(f: FighterBattleState, ch: string) {
    if (f.pos[0] < w && f.pos[1] < h && f.alive && !f.surrendered) {
      grid[f.pos[1]][f.pos[0]] = ch
    }
  }
  // 地形（docs/08 §6.5 的记号）：▢ 立柱、^ 高台、~ 沙坑
  for (const t of cfg.terrain ?? []) {
    const [x, y] = t.pos
    if (x < w && y < h) grid[y][x] = t.kind === 'pillar' ? '▢' : t.kind === 'platform' ? '^' : '~'
  }
  for (const e of enemies) put(e, 'E')
  for (const a of allies) put(a, 'A')
  put(self, '@')
  // 简单坐标边框
  const header = '   ' + Array.from({ length: w }, (_, i) => (i % 10).toString()).join('')
  const body = grid.map((row, y) => `${y.toString().padStart(2, ' ')} ${row.join('')}`).join('\n')
  return `${header}\n${body}\n(@ = 你，A = 友军，E = 敌人，· = 空地${
    cfg.terrain?.length
      ? '，▢ = 立柱：不能站、挡远程视线，^ = 高台：上去多费 1 点移动，居高打人更准更疼，~ = 沙坑：走得慢、站在里面近战伤害打折且更难闪'
      : ''
  })`
}

// LLM 返回 JSON 字串的解析（含 alias → id 映射）
export function parseDecision(
  raw: string,
  aliases: AliasMap,
): { action: GameAction; reasoning?: string } | null {
  let obj: unknown
  try {
    obj = JSON.parse(raw)
  } catch {
    // 也尝试从 markdown code fence 抽
    const m = /\{[\s\S]*\}/.exec(raw)
    if (!m) return null
    try {
      obj = JSON.parse(m[0])
    } catch {
      return null
    }
  }
  if (typeof obj !== 'object' || obj === null) return null
  const o = obj as Record<string, unknown>
  const reasoning = typeof o.reasoning === 'string' ? o.reasoning : undefined
  const a = o.action as Record<string, unknown> | undefined
  if (!a || typeof a.type !== 'string') return null

  switch (a.type) {
    case 'rest':
      return { action: { type: 'rest' }, reasoning }
    case 'surrender':
      return { action: { type: 'surrender' }, reasoning }
    case 'switch_weapon':
      return { action: { type: 'switch_weapon' }, reasoning }
    case 'getup':
      return { action: { type: 'getup' }, reasoning }
    case 'reblance':
      return { action: { type: 'reblance' }, reasoning }
    case 'attack': {
      const target = (a.target ?? a.targetId) as string | undefined
      if (!target) return null
      const id = aliases.byAlias.get(target) ?? target
      return { action: { type: 'attack', targetId: id }, reasoning }
    }
    case 'move': {
      const to = a.to
      if (!Array.isArray(to) || to.length < 2) return null
      const x = Number(to[0])
      const y = Number(to[1])
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null
      return { action: { type: 'move', to: [x, y] }, reasoning }
    }
    default:
      return null
  }
}
