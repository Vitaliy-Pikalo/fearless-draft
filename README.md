# Fearless Draft Organizer

A coach tool for planning League of Legends pick/ban drafts across a best-of-5 series under Fearless Draft rules.

Built for the Cloud9 × JetBrains "Sky's the Limit" hackathon (Category 2: League of Legends macro scouting and draft management).

**Live demo:** https://fearless-draft-mu.vercel.app (plans are saved in your browser; opponent scouting runs locally with the hackathon data, see below)

## The problem

In Fearless Draft, a champion picked in one game of a series can't be picked again in later games. A coach preparing a Bo5 has to plan five drafts at once: spending a comfort pick in game 1 removes it from games 2–5 for both teams. Spreadsheets don't enforce that, and they don't tell you when an edit to game 1 breaks your plan for game 3.

## Features

- **Five drafts, one series.** Standard 20-slot tournament draft (3 bans, 3 picks, 2 bans, 2 picks per side) for G1–G5.
- **Fearless rules enforced.** Champions picked in earlier games are greyed out with "picked by C9 in G1". Bans don't lock. Scope can be both teams (pro default) or per team.
- **Plan across the series.** Planned games count toward later locks, so you can test "what if we spend Azir in G1?". When an earlier edit invalidates a later pick or backup, the slot is outlined in red. Nothing is silently deleted.
- **Backups and notes per slot.** Up to 3 ranked backups ("if Azir is banned, go Orianna"), one-click "use", and a short note.
- **Series flow.** Set results, see the score, and get the side chooser for the next game (the loser of the previous game). The series ends at 3 wins.
- **Opponent scouting with official GRID data.** Enter a team name to analyse their recent series from the hackathon's GRID data: what they pick, what they ban, and what gets banned against them. Their pick counts show as badges on the champion grid.
- **Undo/redo** (Ctrl+Z / Ctrl+Y). The plan is saved in the browser.
- **Share links.** "Share" copies a link that opens the exact plan on another device; incoming plans ask Keep it / Discard before replacing yours, and are rebuilt through the same rule checks. (Built by JetBrains Junie from a task prompt.)
- **Example plan on first visit** (made-up data) so every feature is visible right away; "Load example" brings it back, "New series" starts empty.

## Run locally

Requires Node.js 20.9+ (24 LTS recommended).

```bash
npm install
npm run dev               # http://localhost:3000
```

`data/champions.json` is committed. To refresh it for a new patch, run `npm run fetch:champions` (Riot Data Dragon).

### Opponent scouting (optional)

Scouting reads the hackathon's official GRID data from a **local clone** of [cloud9esports/stl-hackathon-2026-grid-starter](https://github.com/cloud9esports/stl-hackathon-2026-grid-starter), placed next to this project:

```bash
cd ..   # the folder that contains fearless-draft/
git clone --filter=blob:none --sparse https://github.com/cloud9esports/stl-hackathon-2026-grid-starter.git
cd stl-hackathon-2026-grid-starter
git sparse-checkout set meta lol
```

Then run `npm run dev` and use **Scout opponent**. Picks come from `meta/rosters.csv`; bans are streamed from each series' event feed (`lol/*.jsonl.zst`, Node 24's built-in zstd). Set `STL_DATA_DIR` if the clone lives elsewhere.

The data is licensed only for building and judging hackathon projects: it is never committed, bundled or deployed (see `.gitignore`), so scouting is not available on the public demo. As a fallback the server can use the GRID Open Access API when `GRID_API_KEY` is set (`.env.example`).

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `next typegen` + `tsc --noEmit` |
| `npm test` | Vitest (single run) |
| `npm run fetch:champions` | Refresh `data/champions.json` from Data Dragon |

## How it's built

- Next.js (App Router), React, TypeScript (strict), Tailwind CSS.
- All draft and Fearless rules are plain functions in `src/lib/draft/` (`order.ts`, `fearless.ts`, `series.ts`). Each takes the current series and returns a new one, and the UI is a thin layer on top. That makes the rules unit-testable and gives undo/redo for free.
- GRID integration lives in `src/lib/grid/`: `localData.ts` (hackathon data files) and `client.ts` (Open Access API). Tests use synthetic data only.

## JetBrains tools

Built in WebStorm 2026.3 with the Junie coding agent (CLI). The share-link feature was implemented by Junie from a written task (commit `771a9bf`). Project settings (`.idea/`), Junie guidelines (`.junie/AGENTS.md`) and the Junie task and run log (`docs/junie/`) are committed. Full story: **[AI_SHOWCASE.md](AI_SHOWCASE.md)**.

## License

MIT — see [LICENSE](LICENSE).

League of Legends and champion data © Riot Games. Esports data provided by GRID. This project isn't endorsed by Riot Games.
