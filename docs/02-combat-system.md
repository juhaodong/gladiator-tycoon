# 02 · 战斗系统

战斗在 **2D 方格竞技场**上进行，**回合制**，每个斗士的决策由其 `Strategist` 决定（默认规则型，可切 LLM agent，详见 `08-llm-agent-system.md`）。

整个引擎是**纯函数 + 异步事件流**：

- 引擎本身无 DOM 依赖、无 React 依赖
- 每个 turn 通过 `await strategist.decide(...)` 推进，由 Strategist 自然控制节奏（规则型即时返回，LLM 1-3 秒）
- 引擎产出 `BattleEvent[]` 事件流，UI 订阅渲染
- 给定相同 seed + 相同决策记录，能 100% 复盘同一场战斗

> ⚠️ 本篇相比原型有**重大重设计**：抽象一维距离 → 2D 网格 + LoS；硬编码决策树 → Strategist 接口（默认规则、可选 LLM）。详见 `99-design-deviations.md §2.X`。

---

## 1. 战场骨架

### 1.1 网格

| 参数            | 值      |
| --------------- | ------- |
| 默认网格尺寸    | 20 × 14 |
| 小赛 / 1v1 快战 | 12 × 8  |
| 锦标赛 / 团体   | 25 × 18 |

**可站区域不是整块长方形，而是贴合底图那块圆角沙地。** 竞技场底图画的是一块切了四角的沙地，
四周是石墙；网格铺满长方形的话，四个角会落在石墙上 —— 看着能站，实际是画里的墙。

实现上不给引擎加"形状"概念，而是**把沙地之外的格子当成墙**（`domain/combat/shape.ts`）：
墙已经被寻路、视线、移动消耗三处认了，复用它等于零风险接入。形状是超椭圆
`|x/rx|^n + |y/ry|^n ≤ 1`，n=3 时是圆角矩形，只削掉四角，可站格子仍占八成以上
（参数见 `07-data-tables.md` §15）。

> 选**凸**形状是有原因的：凸形状里任意两格之间的直线不会穿出形状，
> 所以视线不会被"沙地外面的墙"莫名挡住。换成凹形状（比如带内凹看台的平面图）就要重新审视 LoS。

详见 `08-llm-agent-system.md §6`。

### 1.2 Turn / Round

- 1 turn = 一个阵营**内**的一个斗士行动一次（不是全员同时）
- 1 round = 两阵营各**所有存活斗士**都行动过一次
- 小赛上限 60 round；周赛 80；锦标 120  
  （原 GDD 是 5/8/12，但实测 1v1 接触+战斗需要的 round 数远超 5。详见 `99-design-deviations.md §2.6`）
- 超过上限未分胜负 → 和局

来源：`[原型 fight.js:343-377]` 的 turn/round 概念保留；上限值从"非测试战斗最多 1 round"扩展为按赛事档次配置（详见 `06-progression.md §3.1`）。

### 1.3 行动顺序

每个 round 开始时，按所有存活斗士的 **`敏捷 + Random(-3, 3)`** 降序排队，依次行动。

> [推断] 原型用 `turnIndex % 2` 简单阵营轮转，但这导致敏捷 30 的斗士和敏捷 5 的斗士行动机会相同。新版按敏捷排序更符合"快斗士先动"的直觉，与属性面板呼应。

### 1.4 阵营 (Side)

`blue` / `red` 两阵营，每阵营 1~N 个斗士。蓝方默认布在网格**左侧 0-4 列**，红方布在**右侧 (width-5)-(width-1) 列**，列内随机分配行。详见 `08-llm-agent-system.md §6.7`。

### 1.5 地形 [补全]

场上除了沙地还有三种地形特征（数字在 `src/data/terrain.ts`，索引见 `07-data-tables.md` §16）：

| 地形 | 移动                  | 战斗                                                                |
| ---- | --------------------- | ------------------------------------------------------------------- |
| 立柱 | 不能站、不能穿        | 挡远程视线（和墙一样）                                              |
| 高台 | 走上去那一步多花 1 点 | 打台下的人 hitProb +5、伤害 ×1.15；站在上面视线能越过 1 格墙 / 立柱 |
| 沙坑 | 走进去那一步消耗 ×1.5 | 站在里面：出近战招式伤害 ×0.9；挨打时 dodgeProb −5（站不稳）        |

- **立柱直接并进墙**（`domain/combat/terrain.ts` 的 `pillarsOf`）：寻路、视线、出场位置三处已经认墙，不另加概念。
  高台 / 沙坑是两个格子集合（`BattleContext.terrain`），由 `grid.ts` 算移动消耗、`resolver.ts` 算命中和伤害时查。
- **「居高临下」只在攻方在台上、守方不在台上时成立**；两人都在台上没有加成。
- **每场的布局按 seed 生成，左右镜像对称**（`generateTerrain`）：只在左半场挑格子，再翻到右半场，
  两队面对的地形一模一样。生成用自己的随机数流，不动战斗那条 —— 同 seed 必复现。
  让开两端的出场带；立柱和高台彼此至少隔 3 格，堵不成墙。小于 16×10 的场地不放地形。
- 布局写进 `battle-begin` 事件的 `terrain` 字段（画面和回放从这里读）；`move` 事件带上实际路线 `path`。
- **规则型 AI 认地形**（`ai.ts`，数字在 `TERRAIN_AI`）：挑落脚点时把地形折成移动点 —— 同样够得着人的格子里，
  高台值得多走 4 点去站，沙坑要省下 3 点才肯站；逼近途中同距的格子先避开沙坑。
  远程武器（far > 3）已经够得着人、脚下不是高台、这一步又走得到一座照样够得着且看得见目标的高台时，先上台再打。
- 玩家自己摆地形的「地形编辑器」（`05-arena-management.md` §3.x）还没做，见 `99-design-deviations.md` §7.24。

---

## 2. 衍生数值

战斗开始时为每个斗士计算下列衍生值（基于基础属性）：

| 衍生值                    | 公式                                          | 来源                              |
| ------------------------- | --------------------------------------------- | --------------------------------- |
| `hp` (最大生命)           | `(200 + 体质 × 10) × (1 - (20 - 意志) / 100)` | `[原型 fight.js:79]`              |
| `st` (最大体力)           | `(30 + 体质 × 3) × (1 - (20 - 意志) / 100)`   | `[原型 fight.js:81]`              |
| `baseAttack`              | `体质 × 2 + 敏捷 × 0.5`                       | `[原型 fight.js:87]`              |
| `movePoints` (每 turn)    | `6 + 敏捷`                                    | `[补全]`（替代原型 baseMovement） |
| `rear` (最近攻击距离, 格) | `主武器.rangeRear`                            | `[原型] + 网格化`                 |
| `far` (最远攻击距离, 格)  | `主武器.rangeFar`                             | `[原型] + 网格化`                 |

### 意志修正系数

`1 - (20 - 意志) / 100` 让意志高的斗士 hp/st 更高：

- 意志 = 0 → 系数 0.8（hp/st × 80%）
- 意志 = 20 → 系数 1.0（基准）
- 意志 = 40 → 系数 1.2（hp/st × 120%）

20 是基准锚点。

---

## 3. 一个 Turn 的生命周期

每个斗士的 turn 严格按以下步骤推进：

```
1. [pre-check] 检查强制状态：
   - stun → 强制 getup，跳到 6
   - skip → 强制 reblance，跳到 6
   - st < 0 → 强制 rest，跳到 6
   - NearDeath (hp < maxHp × 10%) → 触发 NearDeath timing 技能（绝境之虎/全能之神）

2. [available-actions] 引擎枚举本 turn 所有合法动作（见 §4）

3. [decide] await strategist.decide({ self, allies, enemies, terrain, recentEvents, availableActions, fighter })

4. [validate] 校验返回的 action 在 availableActions 内；非法 → 落回 rule-based 决策

5. [execute] 执行动作（移动 / 攻击 / 切武器 / ...）
   - 移动：扣 movePoints，更新位置，发 'move' 事件
   - 攻击：触发 BeforeHit 技能 → 滚命中 → 滚防御 → 算伤害 → 触发 Hitted/Blocked/Dogded 技能 → 发 'damage' 事件
   - 其他：见各动作小节

6. [post] 检查 hp ≤ 0：是 → 标记死亡 + 发 'death' 事件 + 从行动序列移除

7. 等待下一斗士的 turn（实时 1s 节拍 / 玩家加速）
```

---

## 4. 动作空间

每 turn 引擎预计算的合法动作（`availableActions`）由 Strategist 选择：

```ts
type GameAction =
  | { type: 'move'; to: [x, y]; pathPreview: [x, y][]; cost: number }
  | { type: 'attack'; target: FighterId }
  | { type: 'switch_weapon' }
  | { type: 'rest' }
  | { type: 'getup' }
  | { type: 'reblance' }
  | { type: 'surrender' }
```

### 4.1 移动 (move)

- 终点必须：在网格内 + 非墙 + 非他人占用
- 路径用 A\* 或 BFS 找出，消耗按 octile（直 = 2, 斜 = 3, 沙坑 ×1.5, 高台 +1）累加
- 必须 `cost ≤ movePoints`
- 沿路径每经过 1 格更新位置（动画用）

合法动作枚举时，引擎给出**至多 50 个**可达格子（按距目标优先），避免 LLM 输入爆炸。

### 4.2 攻击 (attack)

- 目标存活
- 网格距离 ∈ `[主武器.rear, 主武器.far]`
- 远程：弹药 > 0 + LoS 通畅（`08-llm-agent-system.md §6.4`）
- 攻击不消耗 movePoints，但消耗 5 体力

### 4.3 切换武器 (switch_weapon)

- 有副武器
- 当前主/副互换，`rear`/`far` 自动更新
- 消耗 5 体力，**该 turn 不能再攻击**（换刀冷却）
- 规则型 AI：弹药 ≤ 1 的远程武器算「干了」，不会再把它换回手上（见 `99-design-deviations.md §7.27`）

### 4.4 休息 (rest)

- 体力 +30% maxSt
- 跳过本 turn 攻击与移动
- 给在场所有人发 'rest' 事件（红方知道你在休息，会乘机靠近）

### 4.5 起身 / 寻找平衡 (getup / reblance)

- 由 stun/skip 状态强制触发
- 消耗 5 体力，状态清除，跳过本 turn 其他动作

### 4.6 投降 (surrender)

- 任何时候合法（rule-based 在 hp < 30% 时检定，LLM 自主决定）
- 永久退出本战，但**不死**
- 战后：-10 声望、进入 `injured` 状态（详见 `01-fighter-system.md §10`）

---

## 5. 攻击解算

攻击是战斗最复杂的部分，流程：

```
1. 触发 BeforeHit timing 技能
2. 检查弹药（远程武器）：count > 0 才能放，放完 -1
3. 检查 line of sight（远程）：被墙挡 → 攻击失败（事件 'attack-blocked-los'）
4. 滚 hitProb vs dodgeProb 判命中
   ├─ 未命中 → 触发 NotHitted + Dogded timing → attacker.combo = 0
   └─ 命中 → 继续
5. 防御方有盾 → 检定 block；无盾 → 检定 dodge
   ├─ block 成功 → 伤害打盾 hp → GetBlocked + Blocked 技能 → combo += 1
   ├─ dodge 成功 → 伤害免疫 → Dogded 技能 → combo = 0
   └─ 都失败 → 伤害打斗士 hp → Hitted 技能 → combo += 1
6. 应用所有 buff 倍率
7. 检查 hp ≤ 0：是 → dead = true
```

### 5.1 命中检定

```
hitProb   = 5 + 敏捷 × 2 + Random(-敏捷 × 1.5 + 直觉 × 0.2, 敏捷 × 1.5 + 直觉 × 0.2)
dodgeProb = 敏捷 + 直觉 × 0.2 + Random(-敏捷 + 智慧 × 0.1, 敏捷 + 智慧 × 0.1)
命中 = hitProb > dodgeProb
```

来源：`[原型 fight.js:618-625]`。

**额外网格修正 [补全]**：

- 攻击者站高台 → hitProb +5
- 攻击者从背后（敌人未察觉方向） → hitProb +3
- 防御者站沙坑 → dodgeProb -5（站不稳）

### 5.2 伤害公式

```
amourDiff = 主武器.toughness - 防御方主武器.toughness
damage = baseAttack
       + Random(-体质 + 智慧 × 0.1, 体质 + 智慧 × 0.4)
       + 主武器.damage × (1 + amourDiff × 0.01)
damage *= 1 + (主武器对应熟练度 - 50) × 0.02
对每个 buff: damage *= 1 + buff.effect
```

来源：`[原型 fight.js:641-686]`。

**额外网格修正 [补全]**：

- 高台向下攻击 → damage × 1.15
- 攻击者站在沙坑里出近战招式 → damage × 0.9（站不稳）
- 远程攻击距离每 +5 格 → damage × 0.95（射程惩罚，但保留远程射程优势）

### 5.3 防御检定

**有盾**（左臂举着盾、右手是单手兵器、盾 hp > 0）：滚 hitCalculate（攻击方 → 盾持有者）模拟"挡得住吗"。挡下后**伤害打盾 hp**。盾 hp ≤ 0 就碎了，右手兵器照拿，之后只能闪避。拿双手兵器时盾背在身后，不挡。见 docs/04「盾的规则」、docs/99 §7.31。
来源：`[原型 fight.js:695-712]`。

**无盾**：

```
dodgeChance = 直觉 × 0.7 + 智慧 × 0.7
闪避成功 = Random(0, 100) < dodgeChance
```

**消耗**：成功 block 消耗 10 st；普通 dodge 无消耗。

### 5.4 Combo

- 命中 / block 成功 → `attacker.combo += 1`
- 未命中（dodge 或纯 miss）→ `combo = 0`
- 部分技能（如幽灵连击）在 `combo ≥ 7` 时触发

---

## 6. 体力 (Stamina)

| 事件             | st 变化                              |
| ---------------- | ------------------------------------ |
| 移动（任意距离） | -3 ~ -10（按移动力消耗的 50%）[补全] |
| 攻击             | -5                                   |
| 切武器           | -5                                   |
| 起身 / 寻找平衡  | -5                                   |
| Rest 动作        | + maxSt × 30%                        |
| 成功 block       | -10                                  |
| 每个 round 开始  | +15                                  |
| 部分技能影响     | 见 `03-skills-catalogue.md`          |

来源：`[原型 fight.js:257-263, 615, 758]` + `[补全]` 移动按消耗扣体力的细化。

体力 < 0 强制下回合 rest。

---

## 7. Buff / Debuff

Buff = `{ effect, duration, count }`，每次生效后 count++，count ≥ duration 时移除。

| 名              | effect       | duration | 来源                |
| --------------- | ------------ | -------- | ------------------- |
| BuffDamageUp    | 0.4          | 1        | 碎盾攻击触发        |
| DoubleDamage    | 1.0          | 1        | 幽灵连击 / 毁灭化身 |
| Bleed [补全]    | -5 hp/turn   | 3        | 部分技能            |
| Stagger [补全]  | 命中率 -10pp | 2        | 部分技能            |
| Inspired [补全] | 所有判定 +5  | 5        | 战吼技能            |

来源：`[原型 const.js:221-238]` + `[补全]` 新增 buff。

---

## 8. 武器切换 (战斗中自动)

- **远程弹药耗尽**：弓 count=0 / 投枪 count=0 → 自动切副武器；无副 → 切徒手
- **盾破**：盾 hp ≤ 0 → 盾碎，右手兵器不换（盾是副手，docs/99 §7.31）
- 切换后 `rear`/`far` 更新

来源：`[原型 fight.js:457-495]`。

---

## 9. 投降 / 死亡 / 伤残

| 结局            | 触发                                                                               | 后果                                     |
| --------------- | ---------------------------------------------------------------------------------- | ---------------------------------------- |
| 投降 (Surround) | Strategist 选择 surrender，或 rule-based 在 hp < 30% 滚 `Random(0, 50) > 意志 × 2` | 永久退出本战，-10 声望，战后进入 injured |
| 死亡 (Dead)     | hp ≤ 0                                                                             | 永久死亡；玩家收到信件含完整生平摘要     |
| 伤残 [补全]     | 战后 hp < 30% 滚 30% 概率进入 injured；再次 injured 滚 30% 转 crippled             | 详见 `01-fighter-system.md §10`          |

---

## 10. 战斗结束条件

- 一方全员死亡 / 投降 → 另一方胜
- round 数达到赛事上限仍未决出 → 和局
- 所有斗士主动 retreat 到边界（[补全]，赛事特殊规则） → 按击杀数判胜

来源：`[原型 fight.js:343-377, 775]` + `[补全]` 边界撤退。

---

## 11. 战斗日志 (Combat Log)

日志是玩家**观看战斗的核心媒介**。除了网格视图，右侧还有滚动日志栏。

事件流类型见 `08-llm-agent-system.md §7`。

**看台反应会插进日志里**（斜体 + 图标前缀），与战斗事件按同一时间轴滚动 ——
观众是这场演出的第三个声音。但要划清界限：

> 看台情绪**完全不影响战斗解算** —— 不改命中、不改伤害、不改 AI 决策。
> 它是战斗事件流的**只读派生物**（`domain/audience/crowd.ts` 折叠 `BattleEvent[]`），
> 引擎对它一无所知。这样才能保证"同 seed 必复现"，也才能让直播与回放看到同一份反应。
> 观众唯一的实质作用发生在**赛后**：情绪曲线 → 精彩度 → 满意度 → 门票与涨粉（见 `05` §2.4）。

### 11.1 日志渲染示例

```
[Turn 3 · BLUE] 黑铁·克拉玛尔 → 移动到 (5, 4)
                  「我要绕到弓箭手侧后方」  -- LLM
[Turn 3 · BLUE] 黑铁·克拉玛尔 → 攻击 Antonio·Robinson
                  短剑挥击命中，胸口渗血 (-14 HP)
                  Antonio·Robinson 剩余 38/60 HP
[Turn 4 · RED]  Antonio·Robinson → 后退至 (12, 5)
                  「危险，必须拉开距离重新瞄准」  -- LLM
[Turn 4 · RED]  Antonio·Robinson → 攻击 黑铁·克拉玛尔
                  弓箭射出，被盾牌挡下 (-18 盾 HP, 盾剩余 382)
```

LLM 决策的 `reasoning` **始终显示**（每条 30 字内），让玩家"看到斗士在想什么"。

### 11.2 速度控制

- 1× 默认（每步 1 秒 + LLM 思考时间）
- 2× / 4× 倍速
- 跳到结束（不渲染中间过程，直接给结果）
- 单步（玩家手动按 next，方便调试 / 观赏）

---

## 12. 战斗结算

战斗结束输出：

| 字段                                | 用途                                |
| ----------------------------------- | ----------------------------------- |
| `winner`                            | "blue" / "red" / "draw"             |
| `loserDeaths`                       | 阵亡名单                            |
| `losersInjured`                     | 重伤名单                            |
| `mvp`                               | 输出最高 / 最致命的一个斗士         |
| `goldEarned` / `prestigeEarned`     | 玩家方收益（按赛事档次）            |
| `replayId`                          | 该场战斗的 replay 存档 ID           |
| `llmTokensUsed` / `llmCostEstimate` | （仅 LLM 模式）token 消耗与估算成本 |

详见 `06-progression.md`。

---

## 13. 单测覆盖要点

- 移动消耗：octile 距离计算正确性
- LoS 计算：Bresenham 直线在各种墙体配置下的正确性
- 同一 seed 下规则型 Strategist 100 场战斗 100% 完全一致
- 攻击解算公式：构造极端属性差，验证胜率符合预期
- LLM Strategist mock：用 fake LLM 验证决策记录与回放的一致性
