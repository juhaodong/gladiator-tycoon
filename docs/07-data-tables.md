# 07 · 数值索引

本文档是 GDD 里**所有可平衡数值**的集中索引。每个值的详细解释在对应专题文档里；这里是给数值策划人/工程师做平衡调整时的"一处查改"清单。

代码层面这些数值会全部放在 `src/data/*.ts`，单测引擎与 UI 都从这里取数 —— **永远不要在业务代码里写魔法数**。

---

## 1. 全局常量

```ts
// src/data/constants.ts
export const GAME_CONSTANTS = {
  // 战斗骨架
  GRID_SIZE_DEFAULT: [20, 14],      // 默认战场尺寸（宽 × 高）
  GRID_SIZE_SMALL: [12, 8],         // 小型（小赛/1v1 快战）
  GRID_SIZE_LARGE: [25, 18],        // 大型（团体赛/锦标）
  STARTING_GAP_TILES: 8,            // 蓝红双方起步最少间隔（格）
  ROUND_LIMIT_DAILY: 60,            // 小赛单场最多 round 数（实测 5 太短导致和局）
  ROUND_LIMIT_WEEKLY: 80,           // 周赛
  ROUND_LIMIT_TOURNAMENT: 120,      // 锦标
  // 移动消耗
  MOVE_COST_STRAIGHT: 2,            // 直向移动消耗（点）
  MOVE_COST_DIAGONAL: 3,            // 斜向（octile 整数化）
  MOVE_COST_SAND_MULT: 1.5,         // 沙坑加成
  MOVE_COST_ELEVATION_BONUS: 1,     // 高台 +1 点
  // 体力
  STAMINA_COST_ATTACK: 5,
  STAMINA_COST_SWITCH_WEAPON: 5,
  STAMINA_COST_GETUP: 5,
  STAMINA_COST_MOVE_RATIO: 0.5,     // 移动消耗的 movePoints × 0.5 = 实际 st 消耗
  STAMINA_RECOVERY_PER_ROUND: 15,
  STAMINA_COST_BLOCK: 10,
  STAMINA_REST_RECOVERY_RATIO: 0.3, // rest 回复 maxSt × 0.3
  // 阈值
  SURRENDER_HP_THRESHOLD: 0.3,
  NEAR_DEATH_HP_THRESHOLD: 0.1,
  INJURY_HP_THRESHOLD: 0.3,
  CRIPPLED_HP_THRESHOLD: 0.1,
  // 经济
  RECRUIT_COST: 300,
  TURN_TICK_MS: 1000,
  INFLUENCE_DAILY_GAIN: 3,
  INFLUENCE_TO_GOLD_RATIO: 3,
  LIFESTOCK_COST_PER_FIGHTER_DAY: 2,
  // LLM
  LLM_DEFAULT_PROVIDER: 'deepseek',
  LLM_DEFAULT_MODEL: 'deepseek-chat',
  LLM_TIMEOUT_MS: 10000,            // 单 turn LLM 调用超时回退到规则型
  LLM_MAX_RETRY: 1,
}
```

来源：原型 + 网格化 + LLM 新增。

### `movePoints` 公式

`movePoints = 6 + 敏捷`（每 turn 重置）

- 敏捷 10 → 16 点 → 直走 8 格 / 斜走 5 格
- 敏捷 20 → 26 点 → 直走 13 格 / 斜走 8 格

来源：`[原型 fight.js:88]` 的 `baseMovement = 30 + 敏捷` → 等比缩小到网格。

---

## 2. 稀有度表

```ts
export const RARES = [
  { type: '普通', talent: 1, baseproperty: 5,  baseweapon: 15, threshold: 70,  baseValue: 20,   color: 'black' },
  { type: '优秀', talent: 2, baseproperty: 10, baseweapon: 20, threshold: 90,  baseValue: 100,  color: 'red darken-4' },
  { type: '天才', talent: 3, baseproperty: 15, baseweapon: 30, threshold: 97,  baseValue: 500,  color: 'indigo' },
  { type: '众神化身', talent: 4, baseproperty: 20, baseweapon: 40, threshold: 100, baseValue: 2000, color: 'yellow accent-4' },
]
```

来源：`[原型 const.js:3-45]`。

抽取算法：滚 `Random(40, 100)`，从普通往后第一个 `threshold ≥ r` 命中。

实际概率（修正后基于直接抽样）：
- 普通: 50.8%
- 优秀: 32.8%
- 天才: 11.5%
- 众神化身: 4.9%

---

## 3. 战斗公式

| 公式名 | 表达式 | 来源 |
|---|---|---|
| `hp` (maxHp) | `(200 + 体质×10) × (1 - (20-意志)/100)` | `[原型 fight.js:79]` |
| `st` (maxSt) | `(30 + 体质×3) × (1 - (20-意志)/100)` | `[原型 fight.js:81]` |
| `baseAttack` | `体质×2 + 敏捷×0.5` | `[原型 fight.js:87]` |
| `movePoints` | `6 + 敏捷` | `[补全]` 网格化 |
| `gridDistance` | `max(|x1-x2|, |y1-y2|)` (Chebyshev) | `[补全]` |
| 移动消耗（直） | 2 点 | `[补全]` |
| 移动消耗（斜） | 3 点 | `[补全]` octile |
| `hitProb` | `5 + 敏捷×2 + R(-敏捷×1.5+直觉×0.2, +敏捷×1.5+直觉×0.2)` | `[原型 fight.js:619]` |
| 高台 hitProb 修正 | +5 | `[补全]` |
| 沙坑 dodgeProb 修正 | -5 | `[补全]` |
| `dodgeProb` | `敏捷 + 直觉×0.2 + R(-敏捷+智慧×0.1, +敏捷+智慧×0.1)` | `[原型 fight.js:622]` |
| `dodgeChance` (无盾) | `直觉×0.7 + 智慧×0.7` | `[原型 fight.js:704]` |
| `damage` (基础) | `baseAttack + R(-体质+智慧×0.1, +体质+智慧×0.4) + 武器damage×(1+护甲差×0.01)` | `[原型 fight.js:641-686]` |
| `damage` (熟练度系数) | `× (1 + (主武器熟练度-50) × 0.02)` | `[原型 fight.js:660]` |
| `damage` (buff 倍率) | 逐 buff `× (1 + buff.effect)` | `[原型 fight.js:652]` |
| 高台向下伤害 | `× 1.15` | `[补全]` |
| 远程距离衰减 | 每 +5 格 `× 0.95` | `[补全]` |
| 投降检定 | `Random(0, 50) > 意志 × 2` | `[原型 fight.js:509]` |
| `restoreAmount` (Restore 动作恢复) | `maxSt × 0.3` | [推断] |
| 行动顺序排序键 | `敏捷 + Random(-3, 3)` 降序 | `[补全]` |

`R(a, b)` = `Random(a, b)` 取浮点（不取整）。

---

## 4. 武器表（网格化）

| Idx | 名称 | rear (格) | far (格) | toughness | damage | count/hp | type |
|---|---|---|---|---|---|---|---|
| 0 | 徒手 | 0 | 1 | 0 | 8 | — | BareHand |
| 1 | 短剑 | 0 | 1 | 8 | 12 | — | Single |
| 2 | 双手剑 | 0 | 2 | 12 | 16 | — | Double |
| 3 | 弓箭 | 3 | 25 | 24 | 24 | 15 | Arrow |
| 4 | 长枪 | 1 | 3 | 24 | 12 | — | Long |
| 5 | 投枪 | 2 | 12 | 18 | 36 | 2 | Spire |
| 6 | 盾牌 | 0 | 1 | 16 | 10 | hp 400 | Shield |

来源：原始数值 `[原型 weapon.js:3-58]`；网格化 `[补全]`。

### 网格化映射规则

非线性缩放（保留各武器相对定位）：

| 原型距离 | 网格距离 |
|---|---|
| 0-10 | 0-1 |
| 15-25 | 1-2 |
| 30-35 | 2-3 |
| 200 | 12 |
| 500 | 25 |

---

## 5. 文化加成表

| 文化 | 体 | 敏 | 魅 | 智 | 直 | 意 | 赠送技能 |
|---|---|---|---|---|---|---|---|
| 罗马 | 2 | 2 | 0 | 0 | 0 | 2 | — |
| 高卢 | 0 | 3 | 0 | 0 | 3 | 0 | — |
| 不列颠 | 0 | 0 | 0 | 0 | 0 | 0 | 偏斜 |
| 蛮族 | 3 | 3 | 0 | 0 | 0 | 0 | — |
| 东方 | 0 | 0 | 0 | 8 | 0 | 0 | — |
| 埃及 | 0 | 0 | 8 | 0 | 0 | 0 | — |
| 希腊 | 0 | 0 | 0 | 0 | 0 | 0 | 灵活反击 |
| 波斯 | 0 | 0 | 0 | 0 | 0 | 0 | 致残攻击 |
| 斯拉夫 | 0 | 0 | 0 | 0 | 0 | 0 | 嗜血渴望 |
| 哥特 | 0 | 0 | 0 | 0 | 0 | 0 | 绝境之虎 |
| 耶阿特 | 3 | 3 | 0 | 0 | 0 | 0 | 连击 |
| 北非 | 3 | 1 | 1 | 1 | 1 | 1 | 快速回避 |
| 汉 | 3 | 3 | 1 | 1 | 1 | 1 | — |
| 日本 | 0 | 0 | 0 | 0 | 0 | 0 | 绝境之虎 + 致残攻击 |

来源：`[原型 const.js:62-167]`。

---

## 6. 技能 chance/timing 矩阵

| # | 名称 | timing | chance |
|---|---|---|---|
| 1 | 沉重打击 | Hitted | 15% |
| 2 | 擒抱 | Hitted | 30% |
| 3 | 快速拳击 | Hitted | 10% |
| 4 | 碎盾攻击 | Hitted | 100% |
| 5 | 致命攻击 | Hitted | 20% |
| 6 | 幽灵连击 | Hitted | 100% (条件) |
| 7 | 恩赐解脱 | Hitted | 10% (条件) |
| 8 | 力大无穷 | Hitted | 20% |
| 9 | 连击 | Hitted | 15% |
| 10 | 眩晕重击 | Hitted | 20% |
| 11 | 缴械 | Hitted | 5% |
| 12 | 灵活脚步 | Moving | 100% |
| 13 | 跳跃攻击 | Moving | 100% (1 次/战) |
| 14 | 偏斜 | Dogded | 100% |
| 15 | 迅捷 | Initial | 100% |
| 16 | 快速回避 | Dogded | 100% |
| 17 | 灵活反击 | Dogded | 100% |
| 18 | 致残攻击 | Hitted | 20% |
| 19 | 格挡反击 | Blocked | 20% |
| 20 | 力竭一击 | GetBlocked | 50% |
| 21 | 绝境之虎 | NearDeath | 50% |
| 22 | 嗜血渴望 | Rest | 100% |
| 23 | 震慑 | Rest | 100% |
| S1 | 全能之神 | NearDeath | 100% |
| S2 | 毁灭化身 | Hitted | 100% |

来源：`[原型 Skills.js]` 完整 25 条。

详细 effect 见 `03-skills-catalogue.md`。

---

## 7. 经济参数（[补全]）

| 参数 | 默认值 | 备注 |
|---|---|---|
| 起始 gold | 1000 | |
| 起始 lifestock | 500 | |
| 抽斗士成本 | 300 | `[原型]` |
| 单 lifestock 成本 | 5 gold | |
| 每斗士日 lifestock 消耗 | 2 | |
| 影响力日增 | 3 | `[装饰]` |
| 1 影响力 → gold | 3 | |
| 小赛奖金 | 50-150 | |
| 周赛奖金 | 300-800 | |
| 月度锦标奖金 | 2000-5000 | |
| 跨城邀请奖金 | 10000+ | |
| 终局赛奖金 | 50000 | |

---

## 8. 设施成本与效果 [补全]

| 设施 | L1 成本 | L2 成本 | L3 成本 | 维护费/日 |
|---|---|---|---|---|
| 优秀竞技场 | 默认 | 500 | 1500 | -30 g |
| 石质观众席 | 默认 | 300 | 1000 | -20 g |
| 训练机构 | 默认 | 800 | 2500 | -30 g -30 l |
| 医疗房 | 默认 | 1000 | 3000 | -250 g -250 l |
| 铁匠铺 | 默认 | 600 | 2000 | -100 g -20 l |
| 厨房 | 默认 | 400 | 1200 | -100 g -100 l |
| 妓院 | 默认 | 500 | 1500 | +70 g -100 l |

来源：`[装饰 index.html:117-202]` 数字 + `[补全]` 升级成本与效果。

---

## 9. 声望/社会地位映射

| 状态等级 | 称谓 | 解锁条件 (prestige) |
|---|---|---|
| 1 | 无名经纪人 | 0 |
| 2 | 二流经纪人 | 100 |
| 3 | 小有名气 | 300 |
| 4 | 业内人士 | 800 |
| 5 | 知名经理 | 2000 |
| 6 | 行业明星 | 5000 |
| 7 | 大都市豪门 | 12000 |
| 8 | 元老级 | 25000 |
| 9 | 一代宗师 | 50000 |
| 10 | 传奇 | 100000 |

来源：`[补全]`。

---

## 10. 数据池容量

| 池 | 数量 | 来源 |
|---|---|---|
| 名 | ~200+ | `[原型 const.js]` |
| 姓 | ~400+ | `[原型 const.js]` |
| 文化 | 14 | `[原型 const.js]` |
| 职业 | 20 | `[原型 const.js]` |
| 童年 | 20 | `[原型 const.js]` |
| 成年 | 20 | `[原型 const.js]` |
| 理由 | 20 | `[原型 const.js]` |
| 追求 | 20 | `[原型 const.js]` |
| 天赋 | ~60 | `[原型 const.js]` |
| 通用技能 | 23 | `[原型 Skills.js]` |
| 特殊技能 | 2 | `[原型 Skills.js]` |
| 武器 | 7 | `[原型 weapon.js]` |
| 武器熟练度类别 | 7 | `[原型 const.js]` |
| 属性 | 6 | `[原型 const.js]` |
| 设施 | 7 | `[装饰 index.html]` |

---

## 11. 平衡验证清单（Phase 2 / 3 单测要点）

- [ ] 稀有度分布：10000 次抽样，普通/优秀/天才/众神化身 比例 ≈ 50/33/11/5 ±2pp
- [ ] 战斗胜率：双方完全相同的斗士对打 1000 次，胜率应在 45-55% 区间（先手轻微优势）
- [ ] 远程 vs 近战：弓箭(熟练度 50) vs 短剑(熟练度 50) 同 baseline 战 1000 次，远程胜率 60-70%
- [ ] 文化 buff 影响：罗马 vs 不列颠 (同属性)，1000 战，罗马胜率 55-65%（属性占优）
- [ ] 单场战斗时长：1v1 平均 turn 数 15-30，最大 60（rounds × 行动数）
- [ ] 技能触发频率：100 场战斗里"碎盾攻击"触发次数 ~ 0.2 × 场数（仅对盾兵触发）
- [ ] 经济收支：开局 1000 gold，日均结算后第 7 日应有 500-2000 gold（不破产）
- [ ] 移动消耗：构造各种路径，验证 octile 累加正确（直 2 + 斜 3 + 沙坑 ×1.5）
- [ ] LoS 算法：构造墙体配置 → Bresenham 直线采样正确性
- [ ] Strategist 一致性：同 seed + 同 RuleBasedStrategist 跑 100 场，事件流 100% 完全一致
- [ ] LLM 回放：固定一份决策记录 → 重放产生的事件流与原始战斗一致
- [ ] LLM 非法动作回退：mock LLM 返回非法 action，引擎应回退到 RuleBasedStrategist 而非崩溃

每条都对应一个 vitest 测试用例，CI 中作为 regression 防护。

---

## 12. LLM 参数表（参考）

| 参数 | DeepSeek | Claude Haiku 4.5 |
|---|---|---|
| 模型 ID | `deepseek-chat` | `claude-haiku-4-5-20251001` |
| Base URL | `https://api.deepseek.com/v1/` | `https://api.anthropic.com/v1/` |
| Max output tokens | 200 | 200 |
| Temperature | 0.7 | 0.7 |
| 单 turn 平均输入 tokens | ~2500（首次）/ ~500（命中缓存后） | 同 |
| 单 turn 平均输出 tokens | ~100 | ~100 |
| 单场 1v1 估算成本 | ~$0.012 | ~$0.045 |
| 单场 1v1 估算时延 | ~30 秒 | ~25 秒 |
| Prompt caching | 是（context cache） | 是（cache_control: ephemeral） |
| 超时回退 | 10s 后落回 RuleBasedStrategist | 同 |

实际数字在 Phase 2 接入真实 API 后校准更新。
