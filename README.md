# 竞技场经理 · Gladiator Tycoon

> 单机文字 + 卡片驱动的古罗马角斗士俱乐部经营 + 自动战斗模拟游戏。

抽斗士，规划设施，派他们去沙地上拼出名声、金币与影响力 —— 同时随时可能死在场上。

## 状态

**Phase 1（策划案）已完成。Phase 2（MVP 实现）等待启动。**

当前仓库已搭好脚手架，但游戏逻辑还没动。先 review 策划案，确认设计方向后再开发。

## 策划案 (GDD)

| 文档 | 内容 |
|---|---|
| [00 · 总览](docs/00-overview.md) | 游戏定位、核心循环、目标玩家、美术基调 |
| [01 · 斗士系统](docs/01-fighter-system.md) | 稀有度 / 属性 / 熟练度 / 文化 / 叙事拼接 |
| [02 · 战斗系统](docs/02-combat-system.md) | 回合 / 距离 / 体力 / 命中 / 伤害 / Buff / AI 决策树 |
| [03 · 技能图鉴](docs/03-skills-catalogue.md) | 25 个技能完整规格 + Timing 触发矩阵 |
| [04 · 武器图鉴](docs/04-weapons-catalogue.md) | 7 件武器数值 + 弹药 / 盾耐久 |
| [05 · 竞技场经营](docs/05-arena-management.md) | 经理 / 设施 / 经济循环 |
| [06 · 进阶与赛事](docs/06-progression.md) | 声望 / 影响力 / 观众群 / 赛事赛季 / 死亡伤残 |
| [07 · 数值索引](docs/07-data-tables.md) | 所有可平衡数值的集中清单 |
| [99 · 与原型的差异](docs/99-design-deviations.md) | 相对 2018 年原型的 bug 修复 + 设计偏离 + 补全 |

## 技术栈

- **React 19** · UI
- **Vite 8** · 构建与开发服务器
- **TypeScript** · 严格模式
- **Tailwind CSS 4** · 样式
- **Zustand** · 轻量全局状态
- **Vitest + Testing Library** · 单测

## 命令

```bash
npm install        # 首次拉取依赖
npm run dev        # 开发服务器（默认 http://localhost:5173）
npm run build      # 生产构建
npm run test       # 监听模式跑单测
npm run test:run   # 单次跑单测（CI 用）
npm run lint       # ESLint
npm run format     # Prettier 格式化（含 docs/）
```

## 仓库布局

```
gladiator-tycoon/
├── docs/             # 策划案 (GDD)
├── src/
│   ├── data/         # 游戏数据（typed const）
│   ├── domain/       # 纯逻辑（fighter 生成、combat 引擎、经济、设施）
│   ├── store/        # Zustand 全局状态 + localStorage 持久化
│   ├── pages/        # React 页面组件
│   ├── components/   # 卡片、按钮、对话框等组件
│   ├── hooks/        # 业务 hooks
│   └── styles/       # Tailwind 入口
├── tests/            # vitest 单测
├── public/
└── index.html
```

## 路线图

- **Phase 0 — 仓库脚手架** ✅
- **Phase 1 — 策划案完整写出** ✅
- **Phase 2 — 单机 MVP**（抽斗士 / 收藏 / 战斗 / localStorage）⏳ 待开始
- **Phase 3 — 管理闭环**（时间推进 / 设施 / 赛事 / 声望）
- **Phase 4+** — 赛季 / 剧情 / 图形化战斗动画

## 历史

游戏原型在 2018-2019 年以 PHP + jQuery + Materialize 的形式开发，仓库位于 `juhaodong/combatWinner`。本仓库**不复用任何旧代码**，只继承设计意图，从零用现代 Web 技术栈重写。

旧仓库的"考古"成果（数据表、战斗公式、设施意图）全部固化在 [`docs/`](docs/) 里。

## 许可证

本项目暂未开源。
