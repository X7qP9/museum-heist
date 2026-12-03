# Museum Heist — Frontend Prototype

A colorful, Roblox-inspired 2.5D idle museum for Telegram Mini Apps. This milestone ships the
playable **Museum** screen only: passive income, collecting, exhibit upgrades, defense upgrades and
local navigation. All content is original and generated from R3F primitives — no external assets.

> Prototype scope: single museum wing, local mock data, no backend, no simulated multiplayer.

## Stack

React 18 · TypeScript (strict) · Vite 5 · Tailwind CSS 3 · Three.js · React Three Fiber ·
@react-three/drei · Framer Motion · Lucide React

## Requirements

- Node.js 20+
- npm 9+

## Setup

```bash
npm install
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server on port 5173, bound to all interfaces for phone testing |
| `npm run build` | TypeScript project build + production bundle in `dist/` |
| `npm run preview` | Serve the production bundle on port 4173 |
| `npm run typecheck` | Strict TypeScript check only |

## Play / verify locally

```bash
npm run dev
```

Open `http://localhost:5173` on desktop, or `http://<your-lan-ip>:5173` from a phone on the same
network. The layout accounts for Telegram safe-area insets and `viewportStableHeight`; outside
Telegram it falls back to `100dvh`. Haptics fire through the Telegram SDK when available.

## Automated smoke suite

Requires a running preview server and local Chrome:

```bash
npm run build
npm run preview          # keep running in another shell
node scripts/smoke.cjs   # exits non-zero on any failed check
node scripts/verify-shots.cjs
```

`scripts/smoke.cjs` drives a 390×844 mobile viewport plus a 1280×860 desktop viewport, asserts
rendering, layout, interactions, navigation, persistence and console/page errors, and writes
screenshots plus `report.json` to `smoke-out/` (git-ignored). `scripts/run-smoke.cjs` and
`scripts/run-build.cjs` are thin wrappers that record the exit code to a file.

## Project structure

```
src/
  components/
    layout/        Header, bottom navigation, screen header
    museum/        3D scene, collect dock, exhibit card, detail sheet
    screens/       Museum, Heists, Collection, Defense, Leaderboard
    ui/            Button, Sheet, ProgressBar, Avatar, RarityChip, toasts
  data/            Static catalogue: exhibits, rarities, defenses, heists, leaderboard
  lib/             Formatting, class names, icons
  services/        Persistence boundary (localStorage) and Telegram bridge
  state/           Typed reducer, rules, provider and hooks
  types/           Domain interfaces (player, museum, exhibit, game state)
```

Game data and rules are deliberately separate from components: `GameRepository` is the seam where a
real HTTP API will replace localStorage, and every record matches the typed domain model, so a
backend can return the same shapes.

## Implemented behaviour

- Passive income accrues every tick into a capped vault; **Collect** transfers it to the wallet with
  coin-burst feedback.
- **Upgrade** deducts coins and raises exhibit level (10 % more income per level, cost scales with
  level) up to the exhibit cap.
- Collecting a case in the isometric room or tapping a card opens a detail sheet with the dossier and
  an upgrade action.
- Defense modules upgrade through the same wallet.
- Navigation switches all five screens with animated transitions.
- Progress persists to `localStorage` and is restored on reload; offline time is replayed up to the
  vault cap.

## Preview content

Heists and the leaderboard are static, hand-authored data and are labelled as preview/mock. No fake
multiplayer or live player statistics are shown.

`Collection → Reset save` clears the local prototype save.

## Known limitations

- Single museum wing; no unlocking, heists resolution or backend.
- Bundle is a single ~1.15 MB chunk (R3F); code splitting is planned.
- Resetting data uses `window.confirm`, not a styled dialog.
