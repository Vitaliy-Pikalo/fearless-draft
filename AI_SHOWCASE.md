# AI showcase: building Fearless Draft Organizer with JetBrains tools

Submission for the **Best AI-Powered Workflow Story** bonus (Cloud9 × JetBrains "Sky's the Limit" 2026). It covers how WebStorm and the Junie coding agent were used to build this project. Every claim links to evidence in this repository.

## At a glance

| Tool | Version | What it did | Evidence |
| --- | --- | --- | --- |
| **Junie** (CLI) | 26.12.1 | Built the **share-link feature** end to end from one written task, unattended: link format, decoding, UI, tests, and its own lint/typecheck/test/build checks | commit [`771a9bf`](https://github.com/Vitaliy-Pikalo/fearless-draft/commit/771a9bf), [task prompt](docs/junie/share-link-task.txt), [run log](docs/junie/share-link-run.log) |
| **Junie guidelines** | — | `.junie/AGENTS.md` told Junie the stack, the layout, the "logic as pure functions" rule and the checks to run before finishing | [`.junie/AGENTS.md`](.junie/AGENTS.md) |
| **WebStorm** | 2026.3.1 | The project's IDE: opened, trusted and indexed in WebStorm; project settings and inspection profile committed | [`.idea/`](.idea) |

## The Junie task: share links for a Bo5 plan

### The problem

A coach plans five drafts at once and needs to hand that plan to an analyst on another device. The app stores plans in the browser, so the plan has to travel inside a link. The hard part is trust: a shared link is user-controlled input, and it must never be able to load a draft that breaks Fearless rules.

### The prompt

Junie got one written task ([full text](docs/junie/share-link-task.txt)). The key constraints:

- a compact, **versioned** URL-safe format: not a dump of the whole state object
- decoding must **rebuild the plan through the existing rule engine** (`createSeries()` + `applyAction()`), so a tampered link can't sneak in an illegal draft, and must never throw
- tests: example round-trip, garbage input, a Fearless violation, and a link-length budget (< 2,000 characters)
- UI: a **Share** button, and a **Keep it / Discard** banner for incoming links that leaves the saved plan untouched until the user accepts
- no new dependencies; run lint, typecheck, tests and build, and leave the changes uncommitted for review

### What Junie did

From the [run log](docs/junie/share-link-run.log):

1. **Read the project's rules first.** It opened `.junie/AGENTS.md`, then the reducer (`series.ts`), the types, the example plan and the existing tests.
2. **Followed the guideline about this Next.js version.** `AGENTS.md` says to check the bundled Next.js docs before writing Next.js code, and Junie searched `node_modules/next/dist/docs` for client-component guidance before touching the UI.
3. **Wrote the tests before the implementation.** It created `src/lib/share.test.ts` first, ran it, then wrote `src/lib/share.ts`.
4. **Iterated on failures.** It adjusted a test fixture so the Fearless-violation case really violates a lock, raised an input-size limit, and added a test that side choices and game results survive the round trip.
5. **Checked its own work.** It ran lint, typecheck, the full test suite (75 tests) and a production build, all passing, then `git diff --check`.

**Design choice worth noting:** Junie replays later games first when decoding. That way a plan that legitimately contains a conflict (planned in game 3, then spent in game 1, which the app flags in red) round-trips exactly, while every individual edit still goes through the rule checks.

### Human review

Junie's change was read line by line before committing, and verified independently (lint, typecheck, 75 tests, build, then a browser test of Share, Keep it, Discard and a corrupted link). It was committed unchanged as [`771a9bf`](https://github.com/Vitaliy-Pikalo/fearless-draft/commit/771a9bf) so its work stays attributable. Review found three UX gaps, fixed in a separate commit, [`10045b9`](https://github.com/Vitaliy-Pikalo/fearless-draft/commit/10045b9):

- a corrupted or truncated link failed silently, and now shows a warning with Dismiss
- the "Link copied" label never reset, and now returns to "Share" after 2.5 s
- a blocked clipboard did nothing, and now says "Copy failed"

### What went wrong, and the fix

The first unattended run failed. On Windows, the `junie.bat` launcher cut the multi-line task off at its first line break. Junie received only the first line and correctly replied that the feature was underspecified, without changing any files. Passing the task through the `JUNIE_TASK` environment variable kept the whole prompt intact, and the second run produced the result above.

## Lessons

- **Guidelines files work.** Junie followed `.junie/AGENTS.md`, including the non-obvious rule to read the framework's bundled docs, without being told again in the task.
- **Constraints beat descriptions.** The prompt specified *how correctness is guaranteed* (rebuild through the reducer, never throw, size budget) rather than just the feature. The result needed only UX polish.
- **Commit agent work separately.** Keeping Junie's commit unchanged and fixes in a follow-up makes it clear what the agent did and what review changed.
- **Unattended runs need a clean way in.** On Windows, pass long prompts through `JUNIE_TASK` rather than a command-line argument.

## Other AI assistance

Besides the JetBrains tools above, much of the rest of the app was written with an AI coding assistant (Claude, by Anthropic), with all work reviewed and tested before commit. This document covers the JetBrains-tool workflow, as the bonus asks.
