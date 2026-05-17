# 03 · 技能图鉴

游戏共有 **23 个通用技能 + 2 个特殊技能**。每个技能在特定 timing 触发，按 `chance%` 滚 100 决定是否生效。

技能不会"主动释放"—— 完全由战斗引擎在合适 timing 自动检定。玩家不能选择何时使用。

来源：`[原型 Skills.js]` 全部 25 条 + `[原型 const.js:196-208]` Timing 枚举。

---

## Timing（触发时机）

| 内部键 | 中文 | 触发点 |
|---|---|---|
| `Initial` | 初始 | 战斗开始时（衍生数值算完后一次） |
| `Rest` | 休息 | 每个 round 开始（即每过 20 turn） |
| `BeforeHit` | 攻击时 | 攻击者出手前 |
| `Hitted` | 命中时 | 攻击命中 + 伤害结算完成后 |
| `GetHitted` | 被命中后 | 防御方角度，被命中时（原型拼成 `GetHiited`，修正） |
| `Blocked` | 格挡时 | 防御方成功 block |
| `GetBlocked` | 被格挡时 | 攻击方被 block |
| `NotHitted` | 未命中时 | 攻击方判定为 miss |
| `Dogded` | 闪避后 | 防御方 dodge 成功 |
| `NearDeath` | 濒死 | 防御方 hp < maxHp × 10% 时 |
| `Moving` | 移动中 | 选择 MoveForward / MoveBackward 时 |

---

## Timing 触发矩阵

每个 timing 上挂着哪些技能：

| Timing | 技能列表 |
|---|---|
| Hitted | 沉重打击、擒抱、快速拳击、碎盾攻击、致命攻击、幽灵连击、恩赐解脱、力大无穷、连击、眩晕重击、缴械、致残攻击、毁灭化身 (Special) |
| Moving | 灵活脚步、跳跃攻击 |
| Dogded | 偏斜、快速回避、灵活反击 |
| Initial | 迅捷 |
| Blocked | 格挡反击 |
| GetBlocked | 力竭一击 |
| NearDeath | 绝境之虎、全能之神 (Special) |
| Rest | 嗜血渴望、震慑 |

---

## 通用技能（23 个）

每条技能格式：
- **名称** · timing · chance%
- 描述（战斗日志显示文本）
- 效果（引擎执行）
- 设计意图

### 1. 沉重打击
- timing: Hitted · chance: 15%
- 描述：对手遭受到重击，被击倒在地。
- 效果：`defender.stun = true`；攻击方该 turn 再次行动（`turnIndex++`）
- 意图：让"虎背熊腰"的体力派斗士有奖励 —— 一击打断对手节奏，自己赚一个连击

### 2. 擒抱
- timing: Hitted · chance: 30%
- 描述：(动态拼接) `{攻击方}{防御方} 遭受到[擒抱]，被击倒在地。`
- 效果：若距离 < 主武器 far 范围内且 `!stun`，则 stun = true，攻击方再行动
- 意图：低伤害近战的额外控制收益

### 3. 快速拳击
- timing: Hitted · chance: 10%
- 描述：(攻击方)趁势对(防御方)的脑袋狠狠的来了一下。
- 效果：`defender.hp -= 体质`；`defender.敏捷 -= 1`
- 意图：徒手 / 摔跤手的特色 —— 长期削弱对手机动

### 4. 碎盾攻击
- timing: Hitted · chance: 100%
- 描述：碎盾攻击，对盾牌造成了额外的 N 点伤害。
- 效果：若防御方主武器 type=Shield，给攻击方加一个 BuffDamageUp
- 意图：对盾战术的天然克制 —— 双手武器更容易碎盾

### 5. 致命攻击
- timing: Hitted · chance: 20%
- 描述：致命一击！
- 效果：额外打出 `attacker.baseAttack` 点伤害
- 意图：高输出爆发技 —— 玩家见到立刻紧张

### 6. 幽灵连击
- timing: Hitted · chance: 100%
- 描述：连击进入了幽灵之境。
- 效果：若 `combo >= 7`，给攻击方一个 DoubleDamage buff
- 意图：连击流斗士的终极奖励 —— 一旦"七连"开启，下一击爆炸输出

### 7. 恩赐解脱
- timing: Hitted · chance: 10%
- 描述：你已超脱苦海。
- 效果：若 defender.stun = true，造成 10000 点伤害（必杀）
- 意图：处决倒地对手 —— 适合搭配沉重打击 / 擒抱 / 偏斜的"控杀流"

### 8. 力大无穷
- timing: Hitted · chance: 20%
- 描述：撼山之力。
- 效果：`defender.st -= 40`
- 意图：用打击把对手"打到喘不过气"，强迫休息

### 9. 连击
- timing: Hitted · chance: 15%
- 描述：连击。
- 效果：立即再触发一次 `attack(attacker, defender)`（**递归一层**，避免无限连击）
- 意图：经典加成 —— 增加平均 dps

### 10. 眩晕重击
- timing: Hitted · chance: 20%
- 描述：眩晕重击。
- 效果：defender 所有 6 属性 -1（持续，本场战斗内永久衰减）
- 意图：长 round 战斗里逐步碾压对手

### 11. 缴械
- timing: Hitted · chance: 5%
- 描述：缴械！(攻击方) 打飞了 (防御方) 手里的武器。
- 效果：若 defender 主武器非徒手，互换主/副武器（相当于把它从远程切换到近战、或反之）
- 意图：低概率高破坏的"恶心人"技能

### 12. 灵活脚步
- timing: Moving · chance: 100%
- 描述：以灵活的脚步保持距离。
- 效果：在 AI 决策树里启用"远程斗士距离 < far 时风筝后退"的分支
- 意图：弓箭/投枪斗士的核心技能 —— 没有它远程会被近战秒贴脸

### 13. 跳跃攻击
- timing: Moving · chance: 100%
- 描述：跃身突进！
- 效果：触发一次额外 attack（每场战斗只触发一次，用 `used` 标志锁定）
- 意图：开场爆发 —— 一次性进攻

### 14. 偏斜
- timing: Dogded · chance: 100%
- 描述：偏斜对手攻势。
- 效果：`attacker.skip = true`（攻击方失去下一回合）
- 意图：闪避流斗士的反打机制，配合恩赐解脱可以一套秒

### 15. 迅捷
- timing: Initial · chance: 100%
- 描述：迅捷之姿。
- 效果：`baseMovement += 20`
- 意图：拉开距离 / 风筝的辅助 buff

### 16. 快速回避
- timing: Dogded · chance: 100%
- 描述：快速回避。
- 效果：当前回合 dodge 检定的成本/费用归零（[补全] —— 原型 effect 是空函数，新版补一个有意义的实现）

### 17. 灵活反击
- timing: Dogded · chance: 100%
- 描述：闪避后反击。
- 效果：dodge 成功后立即对攻击方触发一次 attack（[修复] —— 原型这条逻辑 used 标志写反了，新版按设计意图实现）

### 18. 致残攻击
- timing: Hitted · chance: 20%
- 描述：致残攻击。
- 效果：`defender.敏捷 -= 3`（持续衰减）
- 意图：长战削弱对手的命中/闪避

### 19. 格挡反击
- timing: Blocked · chance: 20%
- 描述：成功格挡后顺势反击！
- 效果：`attacker.st -= 10`（指**自己**额外消耗），并立即对攻方发起 attack
- 意图：盾战流的反打机制 —— 站住挨打也能赢

### 20. 力竭一击
- timing: GetBlocked · chance: 50%
- 描述：被挡也要拼命再来。
- 效果：`attacker.st -= 20`，立即再 attack
- 意图：攻击方被挡后的"穷追猛打" —— 风险换爆发

### 21. 绝境之虎
- timing: NearDeath · chance: 50%
- 描述：困兽之斗，力量爆发！
- 效果：`hp += 50`；所有 6 属性 +2
- 意图：濒死翻盘 —— 玩家最爱看的"快死了突然大爆发"瞬间

### 22. 嗜血渴望
- timing: Rest · chance: 100%
- 描述：嗜血。
- 效果：所有属性 += `(maxHp - hp) / 30`（每流失 30 hp 全属性 +1）
- 意图：消耗战 / 蛮族流斗士专属，越打越强

### 23. 震慑
- timing: Rest · chance: 100%
- 描述：威压全场。
- 效果：对手所有 6 属性 -3
- 意图：仪式感强的"震慑全场"技 —— 长战里很恶心人

---

## 特殊技能（SpecialSkill, 2 个）

特殊技能**不进入随机抽取池**，只能通过：
- 文化赠送（部分）
- Phase 3+ 的训练机构高级槽位习得 [补全]
- 死亡的传奇斗士的"遗产"（[补全] —— 让玩家有动力培养顶级斗士）

### S1. 全能之神
- timing: NearDeath · chance: 100%
- 描述：神明垂青。
- 效果：`hp += 50`；所有 6 属性 +3；立即重新触发 think() 选动作
- 意图：比绝境之虎更强、更稀有

### S2. 毁灭化身
- timing: Hitted · chance: 100%
- 描述：吸取对方的鲜血。
- 效果：`attacker.hp += baseAttack × 2 × 0.1`（吸血）；给自己加 DoubleDamage buff
- 意图：恐怖的"吸血+双倍" —— 一旦命中越打越凶

---

## [补全] 新增技能槽位

> Phase 3+ 在原型基础上新增 ~10 个技能，覆盖几个原型没覆盖到的玩法切面：
> - **流血**（Hitted 50%）—— 给对手挂 Bleed buff
> - **盾击**（Blocked 30%）—— block 后伤害反弹
> - **嗜杀本能**（Hitted, 杀人后触发）—— 击杀目标后立即治疗 30% maxHp
> - **战吼**（Initial 100%）—— 战斗开始给己方全员 Inspired buff
> - **绝命冲刺**（NearDeath 30%）—— hp <10% 时移动 +50、攻击 +30%
>
> 具体设计在 Phase 3 时定稿，**不在 Phase 1 范围**。

---

## 技能权重与抽取规则

抽斗士时从 23 个**通用技能**里抽 `稀有度.talent` 个，**不重复**。

**新增 [补全]**：技能也有"稀有度权重"
- 大部分技能 weight = 1（普通）
- 强力技能（恩赐解脱、致命攻击、连击、绝境之虎）weight = 0.5
- "看起来强但容易废"的技能（缴械、震慑）weight = 1
- 平衡数值通过单测验证，详见 `docs/07-data-tables.md`

---

## 技能升级 [补全]

> Phase 3+ 通过训练机构可以让技能"升级"。每个技能有 3 级：
> - **L1**（默认）：原 chance 与 effect
> - **L2**：chance +10pp 或 effect +20%（看技能性质，技能表里 case-by-case）
> - **L3**：chance +20pp 或 effect +50%；解锁额外效果（如沉重打击 L3 同时引发流血）
>
> 升级成本：金币 + 训练时间。详见 `05-arena-management.md` 的训练机构。
