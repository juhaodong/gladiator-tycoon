# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Gladiator Tycoon · 竞技场经理** is a single-player browser game: ancient-Roman gladiator manager + **2D grid auto-battle simulator with LLM agents**. Players recruit fighters and watch them fight on a tactical 2D grid. Each gladiator's combat decisions are made by either a rule-based Strategist (default, offline) or an LLM agent (BYOK — DeepSeek default, Anthropic and OpenAI-compat also supported). The gladiator's culture, backstory, and personality feed into the LLM's system prompt, so a barbarian actually charges and a Greek actually feints.

The codebase is a from-scratch rewrite of a 2018 prototype (`juhaodong/combatWinner`); none of the old PHP/jQuery code was migrated, only the design intent.

Current state: **Phase 2 MVP + Phase 3 economy/calendar + Phase 2.5 audience layer are all in.** Sign in with Google → empty save bootstraps in Firestore → the home page shows **今日赛程** (1–3 ungated 小赛 plus whatever tier the calendar schedules that day) → pick a match, field exactly the squad size it demands → watch the streamed 2D-grid battle read as prose → win tier-scaled gold + prestige, which drives socialStatus → 收工 advances the day (influence, lifestock upkeep, injury recovery, 15% chance of a random event, then the money settles: empty stores auto-buy food, an empty purse borrows from the moneylender at 8% daily compound, and failing to clear the loan by its due day ends the save). Before a match starts you now see **who you are fighting** (full opponent dossiers + a power bar, re-rollable), and you can **自办一场** instead of taking the calendar's invitation: pay the hosting fee, set the ticket price, keep the box-office cut, forgo the city's purse. During the fight a **crowd** sits above the arena — attendance is fixed at planning time, mood swings with every event, and reactions interleave with the chronicle; afterwards the show settles into ticket revenue, audience growth and satisfaction. Fighters who die get a 讣告 with their life story and cause of death, and you choose 葬礼 or 草草处理. Every fighter has a procedurally generated SVG portrait. Both Strategists are wired: RuleBased by default, LLM (DeepSeek) per-fighter in the detail page with automatic fallback. Death is permanent. Save persists to Firestore (`saves/{ownerId}` doc) with the SDK's built-in IndexedDB offline cache covering disconnects.

Opponents are half tier baseline, half your squad, so getting stronger (market or 训练机构) actually wins more; you can host only one show a day. The economy was re-tuned 12-08 against a 30-day simulation (`tests/economy-season.spec.ts`) — see docs/99 §7.26 before re-tuning payouts, hosting or training.

A season is 30 days (`SEASON_DAYS`); 周赛 every 7th day, 月度锦标 on day 15, 跨城邀请赛 on day 25, 终局赛 on day 30. Ending day 30 closes the season (`domain/progression/season.ts`): a rating on the prestige earned *that season*, the best fighter goes on the 传奇墙, the player picks one boon, and the next season's opponents/purses scale up via `seasonDef` (prestige and gates don't) — see docs/99 §7.30. The story runs three seasons (`data/story.ts`), then free play. High tiers are balanced by entry gates (influence / prestige / socialStatus), not by squad size — **never raise a tier's payout without checking its gate.**

Lifestock is a second currency that converts to gold at a punitive 5:1 (emergency purchase), so a facility's listed `-N lifestock` costs 5N gold — its real daily cost is 2-5x the gold figure printed beside it. It has exactly two sources: the 庄园 (capital) and 远征 (fighter-time). See docs/99 §7.18 before touching either.

The game has exactly one lose condition: the loan. `Save.debt` is set the first day the purse can't cover food; `Save.bankruptAt` ends the save. `LOAN.graceDays` is counted from the _first_ borrow and is deliberately not reset by re-borrowing — see docs/99 §7.16 before touching it.

Where the code deliberately narrows what `docs/` specifies (injury recovery is day-counted rather than hp-based, `crippled` is unreachable, audience only moves on funerals, bankruptcy is inert, NPC strength doesn't scale), each narrowing is recorded with its unblocking condition in [docs/99-design-deviations.md](docs/99-design-deviations.md) §7. **Read §7 before extending the economy or the event system** — it says what is deliberately missing versus simply not written yet.

## Source of truth: read [docs/](docs/) first

The design doc in [docs/](docs/) is the canonical spec. **Read it before writing game logic.** Code that disagrees with `docs/` is wrong by definition; flag it to the user rather than silently picking one side.

Quick map:

- [docs/00-overview.md](docs/00-overview.md) — game loop, target player, tone
- [docs/01-fighter-system.md](docs/01-fighter-system.md) — fighter generation algorithm, rarities, attributes, cultures
- [docs/02-combat-system.md](docs/02-combat-system.md) — combat formulas (hit/damage/dodge), AI decision tree, distance system
- [docs/03-skills-catalogue.md](docs/03-skills-catalogue.md) — all 25 skills with timing/chance/effect
- [docs/04-weapons-catalogue.md](docs/04-weapons-catalogue.md) — 7 weapons with stats
- [docs/05-arena-management.md](docs/05-arena-management.md) — facilities, economy, manager
- [docs/06-progression.md](docs/06-progression.md) — prestige, tournaments, season, death/injury
- [docs/07-data-tables.md](docs/07-data-tables.md) — single-page index of every balance number (the place to edit when tuning)
- [docs/08-llm-agent-system.md](docs/08-llm-agent-system.md) — Strategist interface, prompt design, provider adapters, replay
- [docs/99-design-deviations.md](docs/99-design-deviations.md) — every bug fix / design change vs. the 2018 prototype, with rationale (notable: §2.X covers the Phase 1.5 2D-grid + LLM redesign)

The provenance tags `[原型]` / `[装饰]` / `[推断]` / `[补全]` indicate confidence: `[原型]` comes straight from working prototype code, `[装饰]` from static UI in the prototype HTML, `[推断]` is a reasonable extrapolation from the prototype's hints, `[补全]` is fresh design added because the prototype omitted the area. Treat `[原型]` and `[装饰]` as load-bearing; `[推断]` / `[补全]` are open for redesign discussion with the user.

## Commands

```bash
npm run dev        # Vite dev server on http://localhost:5173
npm run test       # Vitest in watch mode
npm run test:run   # Single-shot test run (CI)
npm run build      # tsc -b && vite build
npm run lint       # ESLint
npm run format     # Prettier — formats src/, tests/, AND docs/
```

`tsc -b` runs before `vite build`, so a typecheck error breaks the build. Strict mode is on.

## Architecture

Strict layering — each layer only depends on the ones above it.

```
src/
├── data/           # Pure typed const tables — single source of truth for game numbers.
│                   # Every magic number lives here, never inline in domain/ or pages/.
│                   # tournaments.ts = tiers + schedule; events.ts = random events;
│                   # combatNarration.ts = all battle-log prose templates;
│                   # market.ts = slave-market stock weights + prices; debt.ts = the loan;
│                   # estate.ts / expeditions.ts = the two lifestock faucets;
│                   # audience.ts = attendance/ticket/crowd-mood/settlement numbers;
│                   # portraits.ts = per-culture portrait material pools;
│                   # training.ts = 训练名额/价钱/上限; story.ts = 剧情段落结构（台词在 i18n/messages/story.ts）;
│                   # season.ts = 赛季评级/赏赐/逐季放大; roster.ts RESALE = 卖人行情价.
├── models/         # Plain TS interfaces for *persisted* shapes (Fighter, Manager,
│                   # Save, BattleReplay, BattleEvent). No behaviour, no imports
│                   # beyond data/ types. The schema that goes into Firestore.
├── domain/         # Pure logic. NO React, NO Firebase, NO store. Fully unit-testable.
│   ├── rng.ts      # Seedable RNG (mulberry32) — deterministic replay.
│   ├── fighter/    # generate() — see docs/01
│   ├── avatar/     # portraitOf() — deterministic SVG portrait descriptor, see docs/01 §11
│   ├── audience/   # attendance.ts (到场估算) + crowd.ts (看台情绪/台词) — see docs/05 §2.4
│   ├── combat/
│   │   ├── engine.ts      # Turn loop, emits BattleEvent[]
│   │   ├── resolver.ts    # Hit/damage/dodge formulas — see docs/02 §5
│   │   ├── loadout.ts     # 右手 / 备用 / 左臂盾：单双手握法，盾只配单手兵器 — docs/99 §7.31
│   │   ├── grid.ts        # Chebyshev distance, octile pathfinding, Bresenham LoS
│   │   ├── shape.ts       # 可站区域 = 贴合底图的圆角沙地；外面的格子当墙 — docs/02 §1.1
│   │   ├── ai.ts          # RuleBasedStrategist
│   │   ├── llm/           # LLMStrategist + system-prompt builder — see docs/08
│   │   ├── narrate.ts     # BattleEvent[] → prose chronicle. Deterministic (hash, not RNG)
│   │   ├── postmortem.ts  # who killed whom, with what — feeds the 讣告
│   │   ├── skills.ts      # Skill effect registry keyed by name
│   │   └── types.ts       # Runtime types (FighterBattleState, Strategist, ...)
│   └── progression/       # Economy & time. Pure like combat — see docs/05, docs/06
│       ├── rewards.ts     # settleBattle (purse/prestige + optional show: box office,
│       │                  # audience growth, satisfaction) + applySettlement
│       ├── opponents.ts   # fighterPower + generateOpponents (half tier basePower, half your squad)
│       ├── training.ts    # 训练机构：quoteTraining / applyTraining / busyFighterIds（练过的人当天不上场）
│       ├── story.ts       # 剧情 + 老教头提示：pendingBeat 从存档推导，看过的落 Save.story
│       ├── daily.ts       # advanceDay (influence, lifestock, injury recovery, event roll)
│       ├── debt.ts        # settleFinances — the only lose condition. Auto-buys food,
│       │                  # borrows at 8% daily compound, bankrupts on the due day
│       ├── facilities.ts  # 7 slots, levels, upkeep. All money numbers in data/facilities.ts
│       ├── roster.ts      # barracks beds, broker sale, market listings
│       ├── events.ts      # rollDailyEvent — the 8 random events of docs/06 §5
│       ├── market.ts      # marketStock — the day's 4 named fighters, derived not stored
│       ├── estate.ts      # 庄园 tiers — the only *source* of lifestock
│       ├── expedition.ts  # send a squad away for N days; they return with supplies
│       ├── ledger.ts      # buildLedger — where the money goes, how long it lasts
│       ├── guide.ts       # 新手引导进度 — 从存档推导；三个标记落在 Save.guide
│       │                  # see docs/00「新玩家的前十分钟」
│       ├── schedule.ts    # generateDaySchedule / upcomingCalendar / checkEligibility
│       └── status.ts      # prestige → socialStatus tier lookup
├── lib/            # Cross-cutting infra. Currently just firebase.ts (initializeApp,
│                   # initializeFirestore with persistentLocalCache, initializeAuth).
├── repositories/   # Data-access layer. ONE interface per aggregate root + ONE impl.
│   ├── SaveRepository.ts            # interface
│   ├── FirebaseSaveRepository.ts    # Firestore impl
│   └── ReplayRepository.ts          # interface + FirebaseReplayRepository
├── services/       # Business logic. Orchestrate domain + repos. UI never reaches
│                   # past services into domain/repositories directly.
│   ├── AuthService.ts      # Google sign-in / signOut / onAuthChange
│   ├── SaveService.ts      # loadOrCreate, add/update/removeFighter, applySettlement, advanceDay
│   ├── RecruitService.ts   # canAfford + recruit (uses domain/fighter/generate)
│   ├── BattleService.ts    # start (runs engine, folds the crowd, settles, mutates save, persists replay)
│   ├── MatchService.ts     # planning half: preview (opponents + attendance + box office), startMood, crowdFor
│   ├── llm/                # DeepSeekClient — the only place that holds an API key
│   └── index.ts            # Singleton container; only place that wires repos to services
├── store/          # Zustand. Reads/writes happen via services; store never touches Firebase.
│   ├── auth.ts     # current Firebase user + sign in/out
│   ├── save.ts     # loaded Save + battleSession + lastRecruit + lastDailyReport
│   ├── ui.ts       # Current page + selected fighter id
│   ├── graphics.ts # 3D/2D 画面 + 画质（localStorage；手机默认省电）
│   └── locale.ts   # UI language (localStorage)
├── scene/          # 3D 画面（three.js + React Three Fiber）。纯表现层，只读 models/ data/ 和
│   │               # domain 的类型；不碰 store / services / Firebase。所有模型都是代码拼的低多边形，
│   │               # 没有外部模型或贴图文件（纹理在 textures.ts 里用 canvas 现画）。
│   ├── vrm/        # G1 起的二次元底模：VrmFighter（加载 public/models 下的 CC0 VRM，见 CREDITS.md）、
│   │               # kit.ts（按底模身体尺寸贴合的代码装备）、pose.ts（标准化骨骼 FK + 手脚 IK）
│   ├── fighter/    # look.ts（Portrait + 档案 → 外观）、rig.ts（关节层级 + 零件）、
│   │               # weapons.ts（7 种武器）、pose.ts（按进度 t 算关节角度，不读时钟）
│   ├── SceneCanvas.tsx  # 共用画布：光照、环境反射、阴影、画质分档、触屏相机
│   └── FighterModel.tsx
├── audio/          # WebAudio 合成音效：synth.ts（原语）+ arena.ts（音色与看台底噪）
│                   # 无音频文件；看台底噪由观众情绪驱动 — see docs/05 §2.4.3.1
├── i18n/           # Locales, UI messages (zh canonical + en/de), glossary for data/ names.
│                   # Pure TS; createTranslator(locale) → t() + game-data helpers.
├── hooks/          # useCombatSession (event-stream replay timing), useArenaAudio (事件流 → 声音), useI18n
├── components/     # FighterCard, FighterAvatar, BattleArena, BattleLog, ScheduleBoard,
│                   # MatchDialog (点将 + 对手 + 票价 + 账),
│                   # OpeningLetter (开场信) + GuideScroll (开张单子),
│                   # BattleEndModal, DeathLetterModal, StatBar, SkillBadge, Button
└── pages/          # SignIn, Home, Recruit, Collection, FighterDetail, Battle, Calendar,
                    # Workshop（地址栏 #workshop：模型工坊，不登录、不连 Firebase）
```

Architectural rules to preserve:

1. **`domain/` must not import from `store/`, `pages/`, `components/`, `hooks/`, `react`, `firebase/*`, `repositories/`, `services/`, or `lib/`.** It's a pure library. Type-only imports from `models/` and `data/` are fine. This is what lets the combat engine run under vitest with no DOM and makes replay/RNG-seeding straightforward.
2. **All game numbers come from `src/data/`.** No magic numbers in domain code. When the user asks "tune X", change `data/` first; the rest follows.
3. **`repositories/` is the only place that touches Firestore APIs.** `services/` depend on the repository interface, not the Firebase impl. Swap to a mock or a different backend by editing `services/index.ts` alone.
4. **`services/` is the only layer the store talks to.** Stores never `import firestore from '../lib/firebase'` or call `domain/fighter/generate` directly — they go through a service.
5. **Combat engine emits structured events**, doesn't manipulate the DOM. UI subscribes via `useCombatSession` and renders. The engine is async: each turn does `await strategist.decide(input)`.
6. **Strategist interface is the only seam between engine and AI.** Engine never branches on rule-based vs. LLM. `RuleBasedStrategist` is the default; `LLMStrategist` lives in `domain/combat/llm/`.
7. **The crowd is a read-only fold over the event stream.** `runCrowd(events, seed, startMood)` never feeds back into combat — it changes no roll and no decision. It must stay **prefix-stable**: folding the first N events must equal folding the whole battle and slicing to N. That is what lets the live broadcast and the replay show identical reactions (`tests/audience.spec.ts` guards it).
8. **A match is planned before it is fought.** `MatchPlan` freezes tier, opponents, ticket price and **attendance** at planning time; the settlement reuses those exact numbers. What the player is shown on the 名帖 must be what they get paid.
9. **Combat prose is generated, not hardcoded in the component.** `BattleLog` renders `NarratedLine[]` from `domain/combat/narrate.ts` and does nothing but style them. Any new sentence goes in `data/combatNarration.ts`. Template choice is **hashed on event index, never RNG** — a replay must read word-for-word identically.
10. **The schedule and the market stock are derived, not stored.** `generateDaySchedule(ownerId, dayIndex)` and `marketStock(ownerId, dayIndex)` are pure functions; only `Save.playedMatchIds` / `Save.boughtMarketIds` persist. Anything derived this way must pass `id` into `generateFighter` — the default `randomUUID` would hand out a new identity on every render. See docs/99 §7.8 and §7.17 before changing this.

## Editorial conventions

- Comments default to **Chinese**. Don't auto-translate Chinese identifiers/strings in `data/` to English — the Chinese names there double as IDs (saves, skill registry, replays).
- **UI is multilingual (zh / en / de).** No user-visible string literals in `pages/` or `components/`. UI text lives in per-area modules `src/i18n/messages/{core,arena,fighters,battle,ludus}.ts`, each a `defineMessages({ zh, en, de })` where zh is canonical and en/de must match its shape (type-checked); read it with `const { t } = useI18n()`. Placeholders are `{name}`; plurals are `{n|fighter|fighters}` (picks the word only); use `rich()` when a placeholder must be a React node.
- **Game data is translated at display time**, keyed by the Chinese name or data key: `src/i18n/glossary/{en,de}.ts` (cultures, weapons, rarities, attributes, talents, backstory fragments, names), `glossary/battle*.ts` (skills, narration tables, rule-based reasoning), `glossary/arena.ts` (`arenaText` — tournaments, audience, settlement, ledger), `glossary/ludus*.ts` (`ludusText` — facilities, estate, expeditions, events, roster). When you add an entry to `data/`, add its translations too — the `tests/i18n*.spec.ts` files fail on any gap. German backstory text uses case-specific pronoun placeholders (`{Er}`, `{seinem}`, …).
- **Domain stays language-neutral** (it must not import `i18n/`): it keeps producing the canonical Chinese text and also exposes structured data (event `params`, issue / line `key` + `params`, narration phrase tables passed in as a `NarrationBook`) so the UI can render any locale. Never put translated text into events; the one exception is `FallenFighter.fatalLines` (en/de copies of the death blow, written at settlement because the event stream is gone by the time the letter is read).
- Locale lives in `store/locale.ts` (localStorage, defaults from `navigator.languages`), not in the Firestore save.
- Prettier config: no semicolons, single quotes, trailing commas everywhere (see `.prettierrc`).
- No CSS files outside `src/styles/index.css`; everything is Tailwind classes.
- The color tokens `--color-parchment-*` / `--color-blood-*` / `--color-bronze-*` defined in `src/index.css` are the project palette — prefer them over default Tailwind grays/reds for thematic elements.

## What NOT to do

- ❌ Don't add a router library yet — Phase 2's 5 pages can do with `useState`-driven page switching. Add `react-router` only if the user asks.
- ❌ Don't add Redux/Jotai/Recoil — Zustand is the locked-in choice.
- ❌ Don't introduce a UI component library (shadcn etc.) without asking — keep hand-rolled Tailwind for now to maintain the prototype's "羊皮纸 + 青铜 + 血红" aesthetic without library style noise.
- ❌ Don't migrate any code from the old `combatWinner` repo. The design lives in `docs/`; the implementation must be fresh.
- ❌ Don't re-introduce the `chance` field as if it were a probability — it's a threshold in the prototype, the new version uses real probability tables. See `docs/99-design-deviations.md §1.4`.
- ❌ Don't add a backend server. Persistence is Firestore (project `gladiator-tycoon-jhd`) with Google Sign-In and the SDK's IndexedDB offline cache. Firestore rules enforce `ownerId == auth.uid`. LLM API keys still live in the browser (in the `settings` field of the Save doc, or `import.meta.env.VITE_DEEPSEEK_API_KEY`) and are sent only to the chosen LLM provider.
- ❌ Don't put Firestore calls in stores/components/pages. They go through `services/` → `repositories/`. If you need a new query, add a method to the repository interface first.
- ❌ Don't put `import.meta.env.VITE_FIREBASE_*` reads anywhere except `lib/firebase.ts`. The rest of the code uses the exported `firestore` / `auth` singletons.
- ❌ Don't make engine code depend on LLM. The engine sees only `Strategist`. LLM is a Strategist _implementation_ — adding/removing/swapping providers must not require touching `engine.ts`.
- ❌ Don't reintroduce the 1D abstract distance from the prototype. Combat is 2D grid with Chebyshev distance for range and octile (2/3) for movement. See `docs/02-combat-system.md` and `docs/99-design-deviations.md §2.X`.
- ❌ Don't log or send API keys anywhere. Keys live in `localStorage` under `settings.llm.*Key` and are only used as the Authorization header to the chosen provider's API. No analytics, no telemetry, no logging.
- ❌ Don't re-call the LLM during replay. Replays read stored decisions and reuse them — never re-prompt.

## Verifying changes

When you change game logic, run `npm run test:run` to catch:

- Rarity distribution drift (10000-sample test, ±2pp tolerance)
- Combat consistency (identical fighters' win rate stays in 45-55%)
- Economy balance (no day-7 bankruptcy on default play)

Test specs in `tests/` are the regression net for game balance. See `docs/07-data-tables.md §11` for the full checklist.

For UI changes, run `npm run dev` and click through the affected page yourself. The combat log readability is a design goal — if a battle ends with a confusing log, that's a regression even if tests pass.
