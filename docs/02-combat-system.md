# 02 · 战斗系统

战斗是**自动模拟**的 —— 玩家选择派谁出战，按下"开战"按钮，引擎逐 turn 推进、产出日志、最终给出胜负。玩家**全程无操作干预**。

整个引擎是**纯函数 + 事件流**架构：给定相同的初始状态 + 相同的 seed，能 100% 复盘同一场战斗。

---

## 1. 战斗骨架

### Turn / Round

- 1 turn = 当前阵营的所有存活斗士各做一个动作
- 1 round = 20 turn （`turnIndex > 20` 重置为新 round）
- **非测试战斗**最多打 1 round；超过即和局 —— 但绝大多数战斗在 1 round 内决出胜负
- **测试战斗**无 round 上限，跑到一方死光为止

来源：`[原型 fight.js:343-377]` —— `turnIndex` / `roundIndex` 双索引。

> [推断] 1 round 上限的设计目的：**避免双方都过于保守互相耗死**。新版保留这个机制但允许在赛事级别配置中调整（小赛 1 round / 锦标赛 2 round）。

### 阵营 (Side)

- `blue` / `red` 两阵营，每阵营 1~N 个斗士
- Turn 奇偶决定哪个阵营行动：`turnIndex % 2 === 0` → blue 行动，`% 2 === 1` → red 行动
- 该阵营所有存活斗士**依次行动**（不是同时）

### 距离系统

战斗里**每对**蓝/红斗士各自维护一个距离值（初始 200）。即 1v3 战斗中有 3 组距离对。

```
       blue1 --── 200 ──── red1
                 \
                  ── 200 ──── red2
                  \
                   ── 200 ──── red3
```

`updateDistance(a, b, delta)`：找到包含 `a` 和 `b` 的距离对，加 `delta`，下限 0。

来源：`[原型 fight.js:2, 23-29, 432-452]`。

> [推断] 距离单位是无量纲的"格"。武器射程是从 [0, 500] 的整数。原型没有"地形/障碍物"的概念，距离只是抽象数值。

---

## 2. 衍生数值 (Derived Stats)

战斗开始时为每个斗士计算下列衍生值（基于基础属性）：

| 衍生值 | 公式 | 来源 |
|---|---|---|
| `hp` (最大生命) | `(200 + 体质 × 10) × (1 - (20 - 意志) / 100)` | `[原型 fight.js:79]` |
| `st` (最大体力) | `(30 + 体质 × 3) × (1 - (20 - 意志) / 100)` | `[原型 fight.js:81]` |
| `baseAttack` | `体质 × 2 + 敏捷 × 0.5` | `[原型 fight.js:87]` |
| `baseMovement` | `30 + 敏捷` | `[原型 fight.js:88]` |
| `rear` (最近攻击距离) | `主武器.range[0]` | `[原型 fight.js:91]` |
| `far` (最远攻击距离) | `主武器.range[1]` | `[原型 fight.js:92]` |
| `combo` | 0（初始） | `[原型]` |
| `stun` / `dead` / `skip` | false / false / false | 状态标志 |
| `buff[]` | `[]` | 见 §6 |

### 关于"意志修正系数"

`1 - (20 - 意志) / 100` 这个修正项很有意思：
- 意志 = 0 → 系数 0.8（hp/st × 80%）
- 意志 = 20 → 系数 1.0（基准）
- 意志 = 40 → 系数 1.2（hp/st × 120%）

意味着**意志高的人生命与体力都更耐打**。20 是基准锚点。

> [推断] 这个公式只有在意志 ≤ 100 时不会让系数 > 1.8，但实际属性数值不会超过 35 左右，所以没溢出风险。

---

## 3. 行动决策树 (AI)

每个斗士在自己 turn 内按以下**优先级顺序**选动作（满足第一个条件即停止）：

```
1.  hp < maxHp × 30%
    └─ 滚 Random(0, 50) 检定 vs 意志 × 2
       ├─ 失败 → 投降 (Surround)，斗士永久退出本战
       └─ 成功 → 继续到下条
       此外若 hp < maxHp × 10%，触发 NearDeath timing 的技能（绝境之虎/全能之神）

2.  st (体力) < 0
    └─ 休息 (Restore)，跳过本回合，st += 30%

3.  stun = true（被技能击晕）
    └─ 起身 (Getup)，st -5，stun = false，本回合无攻击

4.  skip = true（失去平衡，被偏斜等技能打断）
    └─ Reblance (寻找平衡)，st -5，skip = false

5.  与目标距离 < rear（贴脸了）
    └─ 后退 (MoveBackward)，st -5
       距离 += min(baseMovement, far - rear)

6.  当前主武器是远程 (Arrow/Spire) 且有"灵活脚步"技能 且距离 ≤ far
    └─ 风筝后退 (MoveBackward)，保持远程射程内的最远距离

7.  距离 > far（够不着）
    └─ 前进 (MoveForward)，st -5
       距离 -= min(baseMovement, 距离 - rear)

8.  距离 ∈ [rear, far]（射程内）
    └─ 攻击 (Attack)，详见 §4
```

来源：`[原型 fight.js:499-539]`。

### 没列出的细节

- **目标选择**：每个斗士在 round 开始时**随机**选一个对方阵营存活斗士作为持续目标（target）。该目标在死亡前一直锁定；目标死亡后下次行动时再随机选一个新目标。来源：`[原型 fight.js:421-429]`。
- **目标距离**：上面所有"距离"指的是 `当前斗士 ↔ 当前 target` 这一对的距离。

---

## 4. 攻击解算

攻击是战斗最复杂的部分。流程：

```
1. 触发 BeforeHit timing 技能（如"碎盾攻击"在出手前检定）
2. 检查弹药（远程武器）：count > 0 才能放
3. 滚 hitProb vs dodgeProb 判定是否命中
   ├─ 未命中 → 触发 NotHitted + Dogded timing 技能 → combo 归 0
   └─ 命中 → 继续
4. 防御方有盾 → 检定 block；无盾 → 检定 dodge
   ├─ block 成功 → 伤害打到盾 hp 上 → 触发 GetBlocked + Blocked 技能 → combo +1
   ├─ dodge 成功 → 伤害免疫 → 触发 Dogded 技能 → combo +1（修复：原型这里有 bug）
   └─ 都失败 → 伤害打到斗士 hp 上 → 触发 Hitted timing 技能 → combo +1
5. 应用 buff 倍率
6. 检查 hp ≤ 0：是 → dead = true，本战死亡
```

### 4.1 命中检定

```
hitProb   = 5 + 敏捷 × 2 + Random(-敏捷 × 1.5 + 直觉 × 0.2, 敏捷 × 1.5 + 直觉 × 0.2)
dodgeProb = 敏捷 + 直觉 × 0.2 + Random(-敏捷 + 智慧 × 0.1, 敏捷 + 智慧 × 0.1)
命中 = hitProb > dodgeProb
```

来源：`[原型 fight.js:618-625]`。

**说人话**：
- `hitProb` 主要靠攻击方的**敏捷**驱动（系数 2），直觉只是微调
- `dodgeProb` 主要靠防御方的**敏捷 + 直觉**
- 双方敏捷差 1 → 攻击方命中率约提升 5-10pp
- 攻击方有 +5 的"先动加成"（公式里那个 +5 常量）

### 4.2 伤害公式

```
amourDiff = 主武器.toughness - 防御方主武器.toughness
damage    = baseAttack 
          + Random(-体质 + 智慧 × 0.1, 体质 + 智慧 × 0.4)
          + 主武器.damage × (1 + amourDiff × 0.01)
damage   *= 1 + (主武器对应熟练度 - 50) × 0.02
对每个 buff:
  damage *= 1 + buff.effect
```

来源：`[原型 fight.js:641-686]`。

**举例**：体质 12、敏捷 8、智慧 10、用单手武器熟练度 60、装短剑（damage 12, toughness 8）打一个装徒手（toughness 0）的人：
- baseAttack = 12 × 2 + 8 × 0.5 = 28
- Random(-12 + 1, 12 + 4) = Random(-11, 16) → 平均 +2.5
- 武器项 = 12 × (1 + 8 × 0.01) = 12.96
- 小计 ≈ 43.5
- 熟练度修正 × 1.2 → ≈ 52
- 无 buff → 最终 52 点

### 4.3 防御检定

**有盾**：滚 hitCalculate（攻击方→盾持有者）模拟"挡得住吗" —— 等价于复用命中算法，相当于一个反向命中检定。挡下后 **伤害进盾 hp** 而不是斗士 hp。盾 hp 归零自动切副武器。

**无盾**：
```
dodgeChance = 直觉 × 0.7 + 智慧 × 0.7
闪避成功 = Random(0, 100) < dodgeChance
```
来源：`[原型 fight.js:695-712]`。

**消耗**：成功 block 消耗 10 st；普通 dodge 无消耗。

### 4.4 Combo

- 命中 / block 成功都让攻击方 `combo += 1`
- 未命中（Dogded 或纯 miss）让 `combo = 0`
- 部分技能（如"幽灵连击"）在 `combo ≥ 7` 时触发额外效果

来源：`[原型 fight.js:754, 761, 781]` 及 `[原型 Skills.js]`。

---

## 5. 体力 (Stamina) 系统

| 事件 | st 变化 |
|---|---|
| 每动作（前进/后退/攻击/切武器/起身/休息检定等） | -5 |
| 回合开始（每过 20 turn） | +15 |
| 成功 block | -10 |
| Restore 动作 | +30%（约 +9 ~ +30 视上限） |
| 部分技能（如"力大无穷"） | 让对手 -40 |

来源：`[原型 fight.js:257-263, 615, 758]`。

体力一旦掉到 < 0，下一 turn 强制 Restore。

---

## 6. Buff / Debuff

Buff 是一个对象 `{ effect: number, duration: number, count: 0 }`：
- `effect` 是伤害倍率附加项（0.4 = +40%，1 = +100%）
- 每次它生效（即下次攻击应用倍率）后 `count++`
- 当 `count ≥ duration` 时，从斗士的 `buff[]` 移除

来源：`[原型 const.js:221-238]` + `[原型 fight.js:652-659]`。

### 常用 Buff 模板

| 名 | effect | duration | 用途 |
|---|---|---|---|
| BuffOrigin | function | 3 | 通用模板 |
| BuffDamageUp | 0.4 | 1 | "下一击伤害 +40%" |
| DoubleDamage | 1.0 | 1 | "下一击伤害 ×2" |

新增 [补全]：
- `Bleed`（流血）：每 turn -5 hp，duration 3
- `Stagger`（虚弱）：命中率 -10pp，duration 2
- `Inspired`（士气高昂）：所有判定 +5，duration 5

---

## 7. 武器切换 (Weapon Switching)

斗士战斗中可能切换武器，触发条件：
1. **远程弹药耗尽**：弓 count=0 / 投枪 count=0 → 切到 secondWeapon；若无副武器则切徒手
2. **盾被打碎**：盾 hp ≤ 0 → 切到 secondWeapon

切换后 `rear`/`far` 自动更新为新武器的射程。

来源：`[原型 fight.js:457-495]`。

新版 [补全]：玩家在战前可以为斗士手动指定 **副武器**（默认随机一把）；持盾斗士的副武器在解算伤害时使用（盾本身不伤人，副武器才是攻击武器）。

---

## 8. 投降 / 死亡 / 伤残

| 结局 | 触发 | 后果 |
|---|---|---|
| 投降 (Surround) | hp < 30% 且 `Random(0, 50) > 意志 × 2` | 永久退出本战，但不死。**新版 [补全]**：投降后会损失 10 声望 + 战后进入 `injured` 状态 |
| 死亡 (Dead) | hp ≤ 0 | 永久死亡，从存档移除。**新版 [补全]**：玩家会收到一封信件，里面是该斗士的完整生平摘要 + 阵亡描述 |
| 伤残 [补全] | 战后 hp < 30% 滚 30% 概率进入 injured | 见 `01-fighter-system.md §10` |

---

## 9. 战斗结束条件

- 一方全员 `dead = true || 投降` → 另一方胜
- 1 round（20 turn）打完仍未决出胜负 → 和局 [推断]：和局不分胜负、不掉声望、双方按"未受伤"结算

来源：`[原型 fight.js:343-377, 775]`。

---

## 10. 战斗日志 (Combat Log)

日志是玩家看战斗的**唯一窗口**（MVP 阶段）。每条日志记录一个事件：

```
[Turn 3] BLUE 黑铁·克拉玛尔 持单手武器 向 RED Antonio·Robinson 接近。
[Turn 3] BLUE 黑铁·克拉玛尔 短剑挥击，命中。对手胸口中剑，渗血 (-12 hp)。
[Turn 3] BLUE 黑铁·克拉玛尔 触发 [致命攻击]：额外造成 22 点伤害。
[Turn 4] RED Antonio·Robinson 试图后退，但已贴近，转为格挡。
```

日志事件类型 [补全]：
- `turn-begin`（turn 开始） / `round-begin`
- `action-announce`（行动声明）
- `attack-attempt` / `hit` / `miss` / `block` / `dodge`
- `damage`（伤害 + 数值）
- `skill-trigger`（技能触发）
- `state-change`（眩晕/解除眩晕/伤残）
- `surrender` / `death`
- `combat-end`

UI 层订阅事件流、渲染成滚动列表。原型用 `setInterval(1000)` 一秒一 turn，给玩家**阅读节奏**。新版保留这个节奏（默认 1 秒/turn，玩家可选 2× / 4× / 即时跳到结果）。

---

## 11. 战斗结算

战斗结束时给出：

| 字段 | 用途 |
|---|---|
| `winner` | "blue" / "red" / "draw" |
| `loserDeaths` | 阵亡名单 |
| `losersInjured` | 重伤名单 |
| `mvp` | 输出最高/最致命的一个斗士 [补全] |
| `goldEarned` | 玩家方赢得的金币（按赛事档次） [补全] |
| `prestigeEarned` | 玩家方赢得的声望 [补全] |
| `logUrl` / `replayId` | 该场日志的存档 ID（用于回看） [补全] |

详见 `06-progression.md`。
