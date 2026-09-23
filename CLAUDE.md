# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Gladiator Tycoon · 竞技场经理** is a single-player browser game: ancient-Roman gladiator manager + **2D grid auto-battle simulator with LLM agents**. Players recruit fighters and watch them fight on a tactical 2D grid. Each gladiator's combat decisions are made by either a rule-based Strategist (default, offline) or an LLM agent (BYOK — DeepSeek default, Anthropic and OpenAI-compat also supported). The gladiator's culture, backstory, and personality feed into the LLM's system prompt, so a barbarian actually charges and a Greek actually feints.

The codebase is a from-scratch rewrite of a 2018 prototype (`juhaodong/combatWinner`); none of the old PHP/jQuery code was migrated, only the design intent.

Current state: **Phase 2 MVP is implemented.** Sign in with Google → empty save bootstraps in Firestore → recruit fighters (300g each) → view collection → pick one and fight a randomly-generated NPC on a 2D grid → watch the replay (RuleBased Strategist; LLM Strategist is a toggle but not yet wired). Death is permanent. Save persists to Firestore (`saves/{ownerId}` doc) with the SDK's built-in IndexedDB offline cache covering disconnects.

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
├── models/         # Plain TS interfaces for *persisted* shapes (Fighter, Manager,
│                   # Save, BattleReplay, BattleEvent). No behaviour, no imports
│                   # beyond data/ types. The schema that goes into Firestore.
├── domain/         # Pure logic. NO React, NO Firebase, NO store. Fully unit-testable.
│   ├── rng.ts      # Seedable RNG (mulberry32) — deterministic replay.
│   ├── fighter/    # generate() — see docs/01
│   └── combat/
│       ├── engine.ts      # Turn loop, emits BattleEvent[]
│       ├── resolver.ts    # Hit/damage/dodge formulas — see docs/02 §5
│       ├── grid.ts        # Chebyshev distance, octile pathfinding, Bresenham LoS
│       ├── ai.ts          # RuleBasedStrategist
│       ├── skills.ts      # Skill effect registry keyed by name
│       └── types.ts       # Runtime types (FighterBattleState, Strategist, ...)
├── lib/            # Cross-cutting infra. Currently just firebase.ts (initializeApp,
│                   # initializeFirestore with persistentLocalCache, initializeAuth).
├── repositories/   # Data-access layer. ONE interface per aggregate root + ONE impl.
│   ├── SaveRepository.ts            # interface
│   ├── FirebaseSaveRepository.ts    # Firestore impl
│   └── ReplayRepository.ts          # interface + FirebaseReplayRepository
├── services/       # Business logic. Orchestrate domain + repos. UI never reaches
│                   # past services into domain/repositories directly.
│   ├── AuthService.ts      # Google sign-in / signOut / onAuthChange
│   ├── SaveService.ts      # loadOrCreate, addFighter, updateFighter, removeFighter
│   ├── RecruitService.ts   # canAfford + recruit (uses domain/fighter/generate)
│   ├── BattleService.ts    # start (runs engine, mutates save, persists replay)
│   └── index.ts            # Singleton container; only place that wires repos to services
├── store/          # Zustand. Reads/writes happen via services; store never touches Firebase.
│   ├── auth.ts     # current Firebase user + sign in/out
│   ├── save.ts     # loaded Save + battleSession + lastRecruit (for UI flash)
│   ├── ui.ts       # Current page + selected fighter id
│   └── locale.ts   # UI language (localStorage)
├── i18n/           # Locales, UI messages (zh canonical + en/de), glossary for data/ names.
│                   # Pure TS; createTranslator(locale) → t() + game-data helpers.
├── hooks/          # useCombatSession (event-stream replay timing), useI18n
├── components/     # FighterCard, BattleGrid, BattleLog, StatBar, SkillBadge, Button
└── pages/          # SignIn, Home, Recruit, Collection, FighterDetail, BattleSetup, Battle
```

Architectural rules to preserve:

1. **`domain/` must not import from `store/`, `pages/`, `components/`, `hooks/`, `react`, `firebase/*`, `repositories/`, `services/`, or `lib/`.** It's a pure library. Type-only imports from `models/` and `data/` are fine. This is what lets the combat engine run under vitest with no DOM and makes replay/RNG-seeding straightforward.
2. **All game numbers come from `src/data/`.** No magic numbers in domain code. When the user asks "tune X", change `data/` first; the rest follows.
3. **`repositories/` is the only place that touches Firestore APIs.** `services/` depend on the repository interface, not the Firebase impl. Swap to a mock or a different backend by editing `services/index.ts` alone.
4. **`services/` is the only layer the store talks to.** Stores never `import firestore from '../lib/firebase'` or call `domain/fighter/generate` directly — they go through a service.
5. **Combat engine emits structured events**, doesn't manipulate the DOM. UI subscribes via `useCombatSession` and renders. The engine is async: each turn does `await strategist.decide(input)`.
6. **Strategist interface is the only seam between engine and AI.** Engine never branches on rule-based vs. LLM. `RuleBasedStrategist` is the default; an `LLMStrategist` will land in `domain/combat/llm/` later.

## Editorial conventions

- Comments default to **Chinese**. Don't auto-translate Chinese identifiers/strings in `data/` to English — the Chinese names there double as IDs (saves, skill registry, replays).
- **UI is multilingual (zh / en / de).** No user-visible string literals in `pages/` or `components/`: add a key to `src/i18n/messages/zh.ts` (canonical) and the same key to `en.ts` / `de.ts` (the `Messages` type enforces parity), then read it with `const { t } = useI18n()`. Placeholders are `{name}`; use `rich()` when a placeholder must be a React node.
- **Game data is translated at display time**, keyed by the Chinese name: `src/i18n/glossary/{en,de}.ts` covers cultures, skills (name / desc / battle-log template), weapons, rarities, attributes, proficiencies, talents, backstory fragments, rule-based reasoning lines. When you add an entry to `data/`, add its translations too — `tests/i18n.spec.ts` fails on any gap. German backstory text uses case-specific pronoun placeholders (`{Er}`, `{seinem}`, …).
- Engine events stay language-neutral: `skill-trigger` carries structured `params` (fighter ids, numbers, weapon name) next to its Chinese `text`, and the UI re-renders it per locale. Never put translated text into events or saves.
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
- ❌ Don't make engine code depend on LLM. The engine sees only `Strategist`. LLM is a Strategist *implementation* — adding/removing/swapping providers must not require touching `engine.ts`.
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
