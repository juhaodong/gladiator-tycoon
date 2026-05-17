# 07 · 数值索引

本文档是 GDD 里**所有可平衡数值**的集中索引。每个值的详细解释在对应专题文档里；这里是给数值策划人/工程师做平衡调整时的"一处查改"清单。

代码层面这些数值会全部放在 `src/data/*.ts`，单测引擎与 UI 都从这里取数 —— **永远不要在业务代码里写魔法数**。

---

## 1. 全局常量

```ts
// src/data/constants.ts
export const GAME_CONSTANTS = {
  INITIAL_DISTANCE: 200,           // 战斗初始距离
  TURNS_PER_ROUND: 20,             // 每 round 多少 turn
  MAX_ROUNDS: 1,                   // 非测试战斗最多 round 数
  STAMINA_COST_PER_ACTION: 5,      // 每个动作扣除的体力
  STAMINA_RECOVERY_PER_ROUND: 15,  // 每 round 开始恢复的体力
  STAMINA_COST_BLOCK: 10,          // 成功 block 额外消耗
  SURRENDER_HP_THRESHOLD: 0.3,     // hp < maxHp * 0.3 触发投降检定
  NEAR_DEATH_HP_THRESHOLD: 0.1,    // hp < maxHp * 0.1 触发 NearDeath 技能
  INJURY_HP_THRESHOLD: 0.3,        // 战斗后 hp < 0.3 进入伤残检定
  CRIPPLED_HP_THRESHOLD: 0.1,
  RECRUIT_COST: 300,               // 抽斗士金币
  TURN_TICK_MS: 1000,              // 战斗 UI 推进速度
  INFLUENCE_DAILY_GAIN: 3,         // 影响力日增
  INFLUENCE_TO_GOLD_RATIO: 3,      // 1 影响力 = 3 gold
  LIFESTOCK_COST_PER_FIGHTER_DAY: 2, // 每斗士每日消耗 lifestock
}
```

来源：`[原型 fight.js:2]`（INITIAL_DISTANCE）+ `[原型 fight.js:372]`（TURNS_PER_ROUND）+ `[原型 fight.js:509]`（HP 阈值）+ `[原型 fight.js:615]`（体力消耗）+ `[原型 index.html:212]`（300 gold）+ `[装饰 index.html:102]`（+3/回合影响力）等。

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
| `baseMovement` | `30 + 敏捷` | `[原型 fight.js:88]` |
| `hitProb` | `5 + 敏捷×2 + R(-敏捷×1.5+直觉×0.2, +敏捷×1.5+直觉×0.2)` | `[原型 fight.js:619]` |
| `dodgeProb` | `敏捷 + 直觉×0.2 + R(-敏捷+智慧×0.1, +敏捷+智慧×0.1)` | `[原型 fight.js:622]` |
| `dodgeChance` (无盾) | `直觉×0.7 + 智慧×0.7` | `[原型 fight.js:704]` |
| `damage` (基础) | `baseAttack + R(-体质+智慧×0.1, +体质+智慧×0.4) + 武器damage×(1+护甲差×0.01)` | `[原型 fight.js:641-686]` |
| `damage` (熟练度系数) | `× (1 + (主武器熟练度-50) × 0.02)` | `[原型 fight.js:660]` |
| `damage` (buff 倍率) | 逐 buff `× (1 + buff.effect)` | `[原型 fight.js:652]` |
| 投降检定 | `Random(0, 50) > 意志 × 2` | `[原型 fight.js:509]` |
| `restoreAmount` (Restore 动作恢复) | `maxSt × 0.3` | [推断] |

`R(a, b)` = `Random(a, b)` 取浮点（不取整）。

---

## 4. 武器表

| Idx | 名称 | rear | far | toughness | damage | count/hp | type |
|---|---|---|---|---|---|---|---|
| 0 | 徒手 | 0 | 10 | 0 | 8 | — | BareHand |
| 1 | 短剑 | 0 | 15 | 8 | 12 | — | Single |
| 2 | 双手剑 | 5 | 25 | 12 | 16 | — | Double |
| 3 | 弓箭 | 35 | 500 | 24 | 24 | 15 | Arrow |
| 4 | 长枪 | 5 | 35 | 24 | 12 | — | Long |
| 5 | 投枪 | 25 | 200 | 18 | 36 | 2 | Spire |
| 6 | 盾牌 | 0 | 20 | 16 | 10 | hp 400 | Shield |

来源：`[原型 weapon.js:3-58]`。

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
- [ ] 单场战斗时长：1v1 平均 turn 数 8-15，最大 20（防止超时和局成为常态）
- [ ] 技能触发频率：100 场战斗里"碎盾攻击"触发次数 ~ 0.2 × 场数（仅对盾兵触发）
- [ ] 经济收支：开局 1000 gold，日均结算后第 7 日应有 500-2000 gold（不破产）

每条都对应一个 vitest 测试用例，CI 中作为 regression 防护。
