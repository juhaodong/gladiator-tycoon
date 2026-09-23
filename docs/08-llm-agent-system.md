# 08 · LLM Agent 系统

战斗中**每个斗士都是一个独立的 LLM agent** —— 由模型基于该斗士的属性、文化、出身故事、当前战况实时决策下一步行动。这是本游戏区别于其他自动战斗游戏的**核心卖点**。

> [补全] 整篇文档都是新设计 —— 原型是简单的硬编码决策树，没有任何 LLM。

---

## 1. 设计目标

| 目标             | 含义                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------ |
| **角色驱动决策** | 蛮族真的会冲锋、希腊真的会引诱反击、东方真的会用诡计 —— 文化/天赋/出身**真的影响**战术选择 |
| **可观赏性**     | 玩家想截图分享"你看我手下这个斗士的思路" —— 每步决策都附带模型的简短推理                   |
| **可选可关**     | LLM 不是必需。规则型 AI 始终可用，玩家可在斗士层面切换                                     |
| **可复盘**       | 战斗结束后能重放（不重新调 LLM —— 决策已记录）                                             |
| **价格可承受**   | 默认 DeepSeek + prompt caching，~$0.02-0.05/场（BYOK）                                     |

---

## 2. Strategist 接口

战斗引擎不直接调 LLM。它只跟一个**抽象决策器**对话：

```ts
// src/domain/combat/strategist.ts
export interface Strategist {
  /** 给定当前战况，返回该斗士本 turn 的行动选择。 */
  decide(input: TurnDecisionInput): Promise<TurnDecision>
}

export interface TurnDecisionInput {
  self: FighterBattleState // 自己的状态（hp/st/位置/buffs/武器）
  allies: FighterBattleState[] // 友军
  enemies: FighterBattleState[] // 敌军
  terrain: BattlefieldTerrain // 网格 + 地形特征
  recentEvents: BattleEvent[] // 最近 5-10 个事件
  availableActions: ActionOption[] // 当前合法动作列表（由引擎预计算）
  fighter: FighterProfile // 斗士基础档案（文化、出身、性格）
}

export interface TurnDecision {
  action: GameAction
  reasoning?: string // LLM 的简短推理（可选，留作日志展示）
}
```

引擎在每个斗士的 turn 上调用 `await strategist.decide(input)`，**不关心**实现是 LLM 还是规则。

### 2.1 两个内置实现

| 类                    | 用途                                                                      |
| --------------------- | ------------------------------------------------------------------------- |
| `RuleBasedStrategist` | 默认。复刻原型的决策树（详见 §3）。无网络、零成本、即时返回               |
| `LLMStrategist`       | 调用 LLM 提供商。可配置 provider（DeepSeek/Anthropic/OpenAI 兼容）+ model |

斗士对象有 `strategist: 'rule-based' \| 'llm'` 字段，战斗启动时按字段分别 wire。

### 2.2 切换 UX

斗士详情页一个开关："**让 [斗士名] 用 LLM 思考战斗**"。打开时显示提醒：

> "战斗中将调用你的 LLM API key。每场战斗预计消耗 ~$0.02（DeepSeek）/ ~$0.05（Claude Haiku）。"

未配置 API key 时该开关禁用，引导玩家到设置页填 key。

---

## 3. 规则型 Strategist（备胎 / 默认）

基本复刻原型 fight.js 的优先级决策树（详见 `02-combat-system.md §3`），但适配 2D 网格：

```
1. hp < maxHp × 30%
   └─ 滚 Random(0, 50) > 意志 × 2  ?  投降 : 继续
2. st < 0 → 休息
3. stun → 起身
4. skip → 寻找平衡
5. 与目标的网格距离 < weapon.rear → 后退（远离敌人）
6. 远程武器 + 距离 ≤ far + 有"灵活脚步" → 风筝后退
7. 距离 > weapon.far → 前进（接近敌人）
8. 距离 ∈ [rear, far] → 攻击
```

网格上的"前进/后退"具体落子：

- 计算与目标的当前网格 dx, dy
- 选一个**朝向 / 远离**目标的合法相邻格（直向优先，斜向次之）
- 检查终点是否被占用 / 是否过墙

规则型 Strategist 还会处理**简单的地形避让**（避开沙坑除非必经；优先靠墙以减少被夹击）。

---

## 4. LLM Strategist

### 4.1 推荐 Provider 与默认模型

| Provider                                        | 默认模型                    | 单 turn 成本（带 prompt cache） | 备注                                          |
| ----------------------------------------------- | --------------------------- | ------------------------------- | --------------------------------------------- |
| **DeepSeek**（默认）                            | `deepseek-chat`             | ~$0.0005 / turn                 | 中文场景最佳，含 prompt caching（命中省 90%） |
| Anthropic                                       | `claude-haiku-4-5-20251001` | ~$0.002 / turn                  | 推理质量稳，cache TTL 5 分钟覆盖一场战斗      |
| OpenAI 兼容（本地 Ollama / Together / Groq 等） | 用户配置                    | 视端点而定                      | 开放扩展                                      |

切换 provider 只是一个 dropdown + base URL + key 输入框。

### 4.2 系统提示词（System Prompt）

每个 LLMStrategist 实例**在战斗开始时构造一次** system prompt（含斗士的不变属性 + 战场骨架），整局战斗保持不变 —— 这是 prompt cache 的核心命中目标。

```text
你正在扮演角斗士「{name}·{familyName}」在罗马竞技场中战斗。

【你的身份】
- 文化：{culture.name}
- 出身：{profession.name} —— {profession.describe}
- 童年：{childHood.describe}
- 成年：{adultHood.describe}
- 走上角斗士这条路的原因：{reason.describe}
- 你最深的追求：{chase.describe}
- 天赋词条：{talent.join("、")}

【你的属性】
- 体质 {体质}，敏捷 {敏捷}，魅力 {魅力}，战斗智慧 {智慧}，直觉 {直觉}，意志 {意志}
- 主武器：{weaponUse.name}（射程 [{rear}, {far}] 格，伤害 {damage}，韧性 {toughness}）
- 副武器：{secondWeapon.name}
- 已知技能：{skill.join("、")}
- HP 上限 {maxHp}，体力上限 {maxSt}
- 每 turn 移动力 = 6 + 敏捷 = {6 + 敏捷}

【场地骨架】
20 × 14 方格竞技场。墙体位置 {walls}。地形特征 {terrainFeatures}。

【行动协议】
每 turn 你会收到当前战况的 JSON，请输出一个**严格 JSON** 决策对象：
{
  "action": <动作类型>,
  "params": <参数>,
  "reasoning": "用一句话说明你的战术意图（用第一人称、贴合你的人设和文化背景）"
}

合法动作类型：
- "move"   params: { "to": [x, y] }  —— 走到坐标 [x,y]
- "attack" params: { "target": "<敌人名字>" }
- "switch_weapon"  params: {}
- "rest"   params: {}   —— 当 st < 0 时强制
- "getup"  params: {}   —— 当 stun 时
- "surrender" params: {}

请用你的人设说话：蛮族粗犷、希腊善辩、东方阴沉。
推理用中文，每次不超过 30 字。
```

#### 4.2.1 缓存策略

- DeepSeek 的 context cache：上面这段 system prompt + 静态战场骨架在第一次请求时建立缓存，后续每 turn 命中
- Anthropic 的 prompt caching：用 `cache_control: ephemeral` 标记到 system prompt 块上，5 分钟 TTL，一场战斗内全命中

#### 4.2.2 输出语言 [补全]

提示词本身始终是中文（人设、规则都以中文为准）。玩家界面语言不是中文时，`BattleService` 通过
`buildSystemPrompt(f, cfg, { replyLanguage })` 在末尾追加一段【输出语言】，要求 `reasoning`
用对应语言（English / Deutsch）书写。JSON key 与 action 取值保持英文不变。回放直接复用存下的
reasoning，所以一场战斗的独白语言以开打时的界面语言为准。

### 4.3 用户消息（User Message，每 turn 发送）

```text
【Turn {turnIndex}】

战场快照：
{networkGrid}

你的状态：HP {hp}/{maxHp}，体力 {st}/{maxSt}，位置 ({x}, {y})，combo {combo}
{buffs ? "你身上的 Buff：..." : ""}

友军：
- {name}, HP {hp}/{maxHp}, 位置 ({x}, {y}), 武器 {weapon}
...

敌军：
- {name}, HP {hp}/{maxHp}, 位置 ({x}, {y}), 武器 {weapon}, 弹药 {ammo?}
...

最近 5 个事件：
- [T2] 你向 Antonio·Robinson 接近至距离 4
- [T2] Antonio·Robinson 用弓箭命中你，造成 18 伤害
- ...

本回合你可以做的合法动作：
- move 到任意非占用、非墙的格子（你的移动力 = 16，斜向 1 步消耗 3 点，直向 1 步消耗 2 点）
- attack 任意距离在 [0, 1] 之间的敌人（短剑射程）
- switch_weapon
- surrender

请决策。
```

战场快照是一段 ASCII 网格（便于 LLM 视觉化），示例：

```
   0  1  2  3  4  5  6  7  8  9  10 11 12 13 14 15 16 17 18 19
0  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
1  .  .  .  .  .  ▢  ▢  .  .  .  .  .  .  .  .  .  .  .  .  .
2  .  .  B  .  .  ▢  ▢  .  .  .  .  .  .  .  R  .  .  .  .  .
3  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
...

B = 蓝方（你），R = 红方（敌），▢ = 墙
```

### 4.4 LLM 响应处理

1. 解析 JSON。失败时**重试一次**带 "请输出严格 JSON" 提示；再失败回退到规则型决策
2. 校验 action 是否在 availableActions 内（防止 LLM 编造非法动作）
3. 提取 `reasoning` 显示在战斗日志侧栏
4. 把决策记录到战斗 replay 中

---

## 5. 动作空间 (Action Space)

引擎每 turn 预计算**当前合法动作列表**传给 Strategist，避免 LLM 输出非法动作。

```ts
type GameAction =
  | { type: 'move'; to: [x: number, y: number] }
  | { type: 'attack'; target: FighterId }
  | { type: 'switch_weapon' }
  | { type: 'rest' }
  | { type: 'getup' }
  | { type: 'reblance' } // 寻找平衡
  | { type: 'surrender' }
```

### 5.1 合法性检查

- `move`: 终点必须是合法网格（在边界内、非墙、非他人占用）；且到达消耗 ≤ 当前 movePoints
- `attack`: 目标存活、距离 ∈ [rear, far]、弹药 > 0（远程）、line of sight 通畅（详见 §6.4）
- `switch_weapon`: 有副武器
- `rest`/`getup`/`reblance`: 状态匹配
- `surrender`: 任何时候都合法

### 5.2 强制动作

某些状态下引擎**跳过 strategist 决策**，直接强制动作：

- `stun = true` → 强制 getup
- `skip = true` → 强制 reblance
- `st < 0` → 强制 rest

这样 LLM 不会被叫去做无聊决策，也省 token。

---

## 6. 2D 网格机制

### 6.1 网格规格

| 参数           | 值                 |
| -------------- | ------------------ |
| 默认尺寸       | 20 × 14 格         |
| 小型（小赛）   | 12 × 8             |
| 大型（团体赛） | 25 × 18            |
| 视觉单格大小   | 32-40 px（视屏幕） |

### 6.2 距离与移动消耗

斗士每 turn 有 `movePoints = 6 + 敏捷` 点移动力。

| 方向             | 消耗 |
| ---------------- | ---- |
| 上下左右（直向） | 2 点 |
| 对角（斜向）     | 3 点 |

举例：敏捷 10 的斗士 movePoints = 16，可以：

- 直走 8 格
- 斜走 5 格（消耗 15 点，余 1 点不够再走）
- 或混合（如 4 直 + 2 斜 = 8 + 6 = 14 点）

### 6.3 网格距离（用于武器射程判定）

两个网格点的距离用 **Chebyshev 距离 + 八方位修正**：

```
dx = |x1 - x2|
dy = |y1 - y2|
gridDistance = max(dx, dy)
```

也就是说"对角距离 = 1"，与直向同。这与移动消耗（斜向更贵）解耦 —— **射程判定看的是空间距离**，**移动看的是地形成本**。

### 6.4 视野 / Line of Sight (LoS)

远程武器（弓箭、投枪）要求**视线通畅** —— 路径上不能有墙阻挡。

实现：用 Bresenham 直线算法采样攻击方→目标之间的网格点，**任一格是墙则视线阻挡**。

近战武器（rear ≤ 1）不需要 LoS（贴脸打，挡了也打到）。

### 6.5 地形特征

| 类型      | 视觉 | 效果                                                    |
| --------- | ---- | ------------------------------------------------------- |
| 普通沙地  | `.`  | 无                                                      |
| 墙 / 立柱 | `▢`  | 不可通行；阻挡视野                                      |
| 沙坑      | `~`  | 通行但移动消耗 ×1.5；近战伤害 -10%（站不稳）            |
| 高台      | `^`  | 通行消耗 +1；攻击下方目标 +15% 伤害 + LoS 可越过 1 格墙 |
| 血迹      | `*`  | 仅视觉；曾发生伤害的格子                                |

地形随**竞技场设施等级**和**赛事种类**不同（详见 `05-arena-management.md`）。

### 6.6 占位规则

同一格**只能站一个斗士**。攻击时不需要占用敌人所在格 —— 远距离判定。

### 6.7 起始布阵

- 蓝方在左侧 0 ~ 4 列、红方在右侧 (width-5) ~ (width-1) 列
- 每方斗士在自方区域**随机分布**（[补全] 后期开放玩家手动布阵）
- 双方距离至少 8 格起步（保证弓箭手有展开空间）

---

## 7. 战斗事件流（更新）

引擎产出的事件结构升级（含网格信息）：

```ts
type BattleEvent =
  | { type: 'turn-begin'; turn: number; round: number; side: 'blue' | 'red' }
  | { type: 'action-announce'; fighter: FighterId; action: GameAction; reasoning?: string }
  | { type: 'move'; fighter: FighterId; from: Pos; to: Pos; path: Pos[]; movePointsUsed: number }
  | { type: 'attack-attempt'; attacker: FighterId; target: FighterId; weapon: string }
  | { type: 'hit' | 'miss' | 'block' | 'dodge'; ... }
  | { type: 'damage'; target: FighterId; amount: number; remainingHp: number }
  | { type: 'skill-trigger'; fighter: FighterId; skillName: string; effectText: string }
  | { type: 'state-change'; fighter: FighterId; change: 'stun' | 'unstun' | 'crippled' | ... }
  | { type: 'death' | 'surrender'; fighter: FighterId }
  | { type: 'combat-end'; winner: 'blue' | 'red' | 'draw'; ... }
```

UI 订阅事件流，渲染：

- **看台**：情绪槽 + 观众反应台词（`domain/audience/crowd.ts` 对同一串事件的只读折叠）
- 网格上的斗士移动动画（CSS transition）
- 攻击连线 / 伤害飘字
- 侧栏战斗日志（含 LLM reasoning）
- 死亡 / 投降的视觉提示

> 看台反应**不经过 LLM**，也不进事件流：它是纯函数 `runCrowd(events, seed, startMood)` 的输出，
> 直播时按已到达的事件前缀算，回放时按整场算再取前缀，两者必须一致（前缀稳定性有单测守着）。
> 这条约束的意义和"回放不重新调用 LLM"是同一条：**同一场战斗，看几次都是同一场**。
>
> [未实装 · 候选] 把当前看台气氛写进 LLM 的 user message，让斗士"感觉到观众"——
> 蛮族在沸腾时更冒进、希腊人在冷场时更爱表演。气氛本身可由事件流复现，所以不破坏回放一致性。

---

## 8. 战斗回放 (Replay)

### 8.1 存储

每场战斗存档为：

```ts
interface BattleReplay {
  id: string
  seed: number // RNG seed
  arena: BattlefieldTerrain
  blueRoster: FighterId[]
  redRoster: FighterId[]
  decisions: Array<{
    // 每 turn 的决策记录
    turn: number
    fighter: FighterId
    decision: TurnDecision
    strategistType: 'rule-based' | 'llm'
    llmReasoning?: string
  }>
  events: BattleEvent[] // 引擎产出的完整事件流
  result: BattleResult
  createdAt: string
}
```

### 8.2 回放

打开 replay 时**不调 LLM** —— 直接重发事件流到 UI，玩家看到的就是当时那场。

成本：0；耗时：玩家选择速度（实时 / 2× / 跳到结束）。

### 8.3 「重新让 LLM 思考一次」按钮 [补全]

赛后可选"让另一个 model（或新版本 prompt）重新跑这场" —— 用同样的 seed + 同样的初始状态，但**调新的 LLM**。看看不同模型/不同 prompt 的策略差异。这是高级玩家功能，主要用于：

- 调试 prompt
- 比较 model（DeepSeek vs Claude）
- 试新 build 后的回归测试

---

## 9. 隐私与安全

- LLM API key 存在浏览器 `localStorage`（**不传到任何服务器**）
- 设置页明确告知风险："keys 存储在本浏览器本地，请不要在公共电脑上使用"
- 调用 LLM 时**只发送斗士战况，不包含玩家身份**（key 例外当然是必须的）
- 提供"清除所有 key" 按钮

---

## 10. 价格表（参考）

DeepSeek（2026 年 1 月价格）：

- 输入（cache miss）: $0.27 / 1M tokens
- 输入（cache hit）: $0.027 / 1M tokens
- 输出: $1.10 / 1M tokens

单场 1v1 战斗的预期 token 消耗：

- system prompt（首次）: ~2k tokens（cache miss）
- system prompt（后续 turn）: ~2k tokens（cache hit）
- 每 turn user message: ~500 tokens
- 每 turn 输出: ~100 tokens
- 假设 20 turns × 2 阵营 = 40 次调用

成本估算：

```
首次:    2000 × 0.27/1M = $0.00054
后续 cache hit: 39 × 2000 × 0.027/1M = $0.0021
所有 user input: 40 × 500 × 0.27/1M = $0.0054
所有 output:    40 × 100 × 1.10/1M = $0.0044
总计: ~$0.012 / 场 1v1 战斗
```

Anthropic Haiku 4.5 大约 4-5 倍贵 → ~$0.05 / 场。

**这些数字是规划用的，实际数值在 Phase 2 实现后通过真实 API 调用校准并写回 `docs/07-data-tables.md`。**

---

## 11. 与原型的关系

| 原型部分                      | 新版处理                                                    |
| ----------------------------- | ----------------------------------------------------------- |
| `fight.js` 决策树 `think()`   | 拆为 `RuleBasedStrategist`，作为 `LLMStrategist` 的兜底     |
| `Actions` / `DefActions` 枚举 | 升级为 `GameAction` discriminated union                     |
| 抽象距离（一维数字）          | 二维网格坐标 + Chebyshev 距离 + LoS                         |
| `setInterval(1000)` 推进      | 由 Strategist 的 async 响应自然推进（LLM ~1-3s，规则 ~0ms） |
