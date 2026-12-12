# Fearless Draft Organizer

A coach tool for planning pick/ban drafts across a League of Legends best-of-5 series under Fearless Draft rules.

Built for the Cloud9 Ã— JetBrains "Sky's the Limit" hackathon (Category 2: League of Legends draft management).

## Run locally

Requires Node.js 20.9+ (24 LTS recommended).

```bash
npm install
npm run fetch:champions   # pulls the current champion list from Riot Data Dragon -> data/champions.json
npm run dev               # http://localhost:3000
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `next typegen` + `tsc --noEmit` |
| `npm test` | Vitest (single run) |
| `npm run fetch:champions` | Refresh `data/champions.json` from Data Dragon |

## JetBrains tools

Built in WebStorm with Junie. (Details to be added.)

## License

MIT â€” see [LICENSE](LICENSE).

League of Legends and champion data Â© Riot Games. This project isn't endorsed by Riot Games.
