# 竞技场经理 · Gladiator Tycoon

> 2D 网格战术 + AI agent 驱动的古罗马角斗士俱乐部经营游戏。

**线上：https://gladiator-tycoon-jhd.web.app**

抽斗士，规划设施，派他们去 2D 沙地竞技场战斗。每个斗士都是独立的 AI agent —— 蛮族真的会冲锋、希腊真的会智斗、东方真的会用诡计 —— 你**不能在战斗中干预**，只能看他们用自己的性格在沙地上拼出名声、金币与影响力，同时随时可能死在场上。

## 状态

可玩。经营、赛程、经济、3D 战棋式战斗、剧情与教学都已上线，详见 [CLAUDE.md](CLAUDE.md) 开头的现状说明。

## 策划案 (GDD)

| 文档                                               | 内容                                                |
| -------------------------------------------------- | --------------------------------------------------- |
| [00 · 总览](docs/00-overview.md)                   | 游戏定位、核心循环、目标玩家、美术基调              |
| [01 · 斗士系统](docs/01-fighter-system.md)         | 稀有度 / 属性 / 熟练度 / 文化 / 叙事拼接            |
| [02 · 战斗系统](docs/02-combat-system.md)          | 回合 / 距离 / 体力 / 命中 / 伤害 / Buff / AI 决策树 |
| [03 · 技能图鉴](docs/03-skills-catalogue.md)       | 25 个技能完整规格 + Timing 触发矩阵                 |
| [04 · 武器图鉴](docs/04-weapons-catalogue.md)      | 7 件武器数值 + 弹药 / 盾耐久                        |
| [05 · 竞技场经营](docs/05-arena-management.md)     | 经理 / 设施 / 经济循环                              |
| [06 · 进阶与赛事](docs/06-progression.md)          | 声望 / 影响力 / 观众群 / 赛事赛季 / 死亡伤残        |
| [07 · 数值索引](docs/07-data-tables.md)            | 所有可平衡数值的集中清单                            |
| [08 · LLM Agent 系统](docs/08-llm-agent-system.md) | Strategist 接口 / 提示词 / provider 适配 / 战斗回放 |
| [99 · 与原型的差异](docs/99-design-deviations.md)  | 相对 2018 年原型的 bug 修复 + 设计偏离 + 补全       |

## 技术栈

- **React 19** · UI
- **three.js + React Three Fiber + three-vrm** · 3D 竞技场与斗士
- **Firebase** · Google 登录 + Firestore 存档 + Hosting
- **Vite 8** · 构建与开发服务器
- **TypeScript** · 严格模式
- **Tailwind CSS 4** · 样式（含网格 / 卡片 / 战斗动画）
- **Zustand** · 全局状态
- **Vitest + Testing Library** · 单测
- **LLM provider 适配器**（BYOK）：DeepSeek（默认）/ Anthropic Claude / OpenAI 兼容端点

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

## 部署

托管在 Firebase Hosting（项目 `gladiator-tycoon-jhd`），配置在 `firebase.json` 的 `hosting` 段：
`dist/` 为根、所有路径 rewrite 到 `index.html`（SPA）、`assets/**` 长缓存 + `index.html` 不缓存。

```bash
npm run build && firebase deploy --only hosting    # 手动发一次正式站
firebase hosting:channel:deploy <名字> --expires 7d # 开一条临时预览
```

平时不用手动发 —— `.github/workflows/` 里两条流水线接管了：

| 触发           | 干什么                                                              |
| -------------- | ------------------------------------------------------------------- |
| push 到 `main` | 类型检查 → lint → 单测 → 构建 → 发布到正式站                        |
| 开 / 更新 PR   | 同上，但发到一条 7 天后过期的 preview channel，并把链接贴成 PR 评论 |

认证走 **Workload Identity Federation**：仓库里**没有任何长期密钥**。每次运行由 GitHub 签发
一个 OIDC 令牌，在 Google 那边换成 `github-deployer` 服务账号的短期凭证；池与提供方绑死了
`repo=juhaodong/gladiator-tycoon`，别的仓库拿不到。CI 只依赖 6 个 `VITE_FIREBASE_*` variables
（前端配置，本来就会打进 bundle，是公开值）。

> preview channel 的域名（`...--pr-N-xxxx.web.app`）会被 Firebase **自动加进 Auth 授权域名**，
> 所以预览站上的 Google 登录开箱可用。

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
- **Phase 1.5 — 战斗系统重设计**（2D 网格 + LLM agent + Strategist 接口） ✅
- **Phase 2 — 单机 MVP**（抽斗士 / 收藏 / 2D 网格战斗 / 规则型 Strategist） ✅
- **Phase 2.5 — LLM Strategist 接入**（DeepSeek + Claude provider 适配 + 战斗回放） ✅
- **Phase 3 — 管理闭环**（时间推进 / 设施 / 地形 / 赛事 / 声望 / 债务） ✅
- **3D 化**（VRM 底模 / 动画库 / 3D 竞技场 / 战棋式战斗） ✅
- ~~**Phase 4+** — 赛季 / 剧情扩写~~ 多赛季循环（季末评级、传奇墙、赛季赏赐、逐季变大的场子）+ 第二、三季剧情

## 历史

游戏原型在 2018-2019 年以 PHP + jQuery + Materialize 的形式开发，仓库位于 `juhaodong/combatWinner`。本仓库**不复用任何旧代码**，只继承设计意图，从零用现代 Web 技术栈重写。

旧仓库的"考古"成果（数据表、战斗公式、设施意图）全部固化在 [`docs/`](docs/) 里。

## 自己跑起来

复制 `.env.example` 为 `.env`，填上你自己 Firebase 项目的 `VITE_FIREBASE_*` 前端配置（Authentication 打开 Google 登录，建一个 Firestore 库，规则用仓库里的 `firestore.rules`）。只想看界面的话，开发服务器地址后面加 `?offline` 就能不连 Firebase、存档放在 localStorage。LLM 斗士需要你自己的 DeepSeek / Anthropic / OpenAI 兼容 key，只存在浏览器里。

## 许可证

代码和本项目自制的图片按 [MIT](LICENSE) 发布。

第三方素材保留各自的许可，出处和改动都记在 [CREDITS.md](CREDITS.md)：

- 3D 底模 `public/models/*.vrm`：VRoid Project 的样例模型，**CC0**。
- 动画 `public/anim/ual.json`：Quaternius「Universal Animation Library」1 与 2，**CC0 1.0**。
- 字体 Noto Sans SC、Barlow Condensed：**SIL OFL 1.1**。

致谢 VRoid Project（pixiv）、Quaternius，以及 OpenGameArt 上的上传者 hecko。
