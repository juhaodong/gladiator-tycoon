# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Gladiator Tycoon · 竞技场经理** is a single-player browser game: ancient-Roman gladiator manager + auto-battle simulator. Players recruit fighters, train them, manage facilities, and watch them fight automatically. The codebase is a from-scratch rewrite of a 2018 prototype (`juhaodong/combatWinner`); none of the old PHP/jQuery code was migrated, only the design intent.

Current state: **Phase 1 (design doc) is complete. Phase 2 (MVP implementation) has not started.** The scaffold runs (`npm run dev` shows a placeholder welcome page) but no game logic exists in `src/`.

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
- [docs/99-design-deviations.md](docs/99-design-deviations.md) — every bug fix / design change vs. the 2018 prototype, with rationale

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

## Architecture (planned, not yet built)

The repo layout is set up but most folders are empty. The intended split is:

```
src/
├── data/           # Pure typed const tables — single source of truth for game numbers
│                   # Every magic number lives here, never inline in domain/ or pages/
├── domain/         # Pure logic, NO React imports. Fully unit-testable.
│   ├── rng.ts      # Seedable RNG (mulberry32) — needed for deterministic replay
│   ├── fighter/    # generate() — see docs/01
│   ├── combat/
│   │   ├── engine.ts    # Turn loop, emits structured events
│   │   ├── resolver.ts  # Hit/damage/dodge formulas — see docs/02
│   │   ├── ai.ts        # Action decision tree — see docs/02 §3
│   │   └── skills.ts    # Skill effect registry keyed by name
│   ├── economy/    # Gold/lifestock/influence accounting
│   └── facility/   # Facility tree (Phase 3+)
├── store/          # Zustand stores with persist middleware (localStorage)
│   ├── save.ts     # Game save state
│   └── ui.ts       # Current page, modals, combat session
├── pages/          # Top-level routes — Home, Recruit, Collection, Battle
├── components/     # FighterCard, StatBar, SkillBadge, LogPane...
└── hooks/          # Business hooks like useCombatSession
```

Three architectural rules to preserve:

1. **`domain/` must not import from `store/`, `pages/`, `components/`, `hooks/`, or `react`.** It's a pure library. This lets us unit-test the combat engine with `vitest run` without a DOM and makes replay/RNG-seeding straightforward.
2. **All game numbers come from `src/data/`.** No magic numbers in domain code. When the user asks "tune X", change `data/` first; the rest follows.
3. **Combat engine emits structured events**, doesn't manipulate DOM. UI subscribes via `useCombatSession` and renders. This is the single biggest difference from the prototype (`fight.js` directly stuffed strings into `#battleScene`).

## Editorial conventions

- Strings and comments default to **Chinese** (this is a Chinese-language game). Don't auto-translate Chinese identifiers/strings to English.
- Prettier config: no semicolons, single quotes, trailing commas everywhere (see `.prettierrc`).
- No CSS files outside `src/styles/index.css`; everything is Tailwind classes.
- The color tokens `--color-parchment-*` / `--color-blood-*` / `--color-bronze-*` defined in `src/index.css` are the project palette — prefer them over default Tailwind grays/reds for thematic elements.

## What NOT to do

- ❌ Don't add a router library yet — Phase 2's 4 pages can do with `useState`-driven page switching. Add `react-router` only if the user asks.
- ❌ Don't add Redux/Jotai/Recoil — Zustand is the locked-in choice (`docs/99-design-deviations.md` is not a place to revisit framework decisions).
- ❌ Don't introduce a UI component library (shadcn etc.) without asking — keep hand-rolled Tailwind for now to maintain the prototype's "羊皮纸 + 青铜 + 血红" aesthetic without library style noise.
- ❌ Don't migrate any code from the old `combatWinner` repo. The design lives in `docs/`; the implementation must be fresh.
- ❌ Don't re-introduce the `chance` field as if it were a probability — it's a threshold in the prototype, the new version uses real probability tables. See `docs/99-design-deviations.md §1.4`.
- ❌ Don't add PHP/server features — this is a single-player offline game. All persistence is localStorage via Zustand's `persist` middleware.

## Verifying changes

When you change game logic, run `npm run test:run` to catch:
- Rarity distribution drift (10000-sample test, ±2pp tolerance)
- Combat consistency (identical fighters' win rate stays in 45-55%)
- Economy balance (no day-7 bankruptcy on default play)

Test specs in `tests/` are the regression net for game balance. See `docs/07-data-tables.md §11` for the full checklist.

For UI changes, run `npm run dev` and click through the affected page yourself. The combat log readability is a design goal — if a battle ends with a confusing log, that's a regression even if tests pass.
