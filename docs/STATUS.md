# LumaLab — Status

Only observed facts. Update in every PR.

## Current state (2026-12-05)

- **T0 Repo foundation: done** (Claude, committed directly to `main` as the bootstrap, per team decision).
- No product features implemented. The app renders a scaffold placeholder only.
- Proposal draft: `docs/proposal/LumaLab_Proposal.docx` (title page + 3 pages, TNR 12, single spacing; page count checked by exporting through MS Word). **Team must rewrite it in their own words before submitting** (brief: >5% GenAI → −5).
- Next: T1 (domain core + store) and T2 (renderer greybox), both Codex, in parallel.

## T0 verification (Windows 11, T480, 2026-12-05)

| Check      | Command                         | Result                                                       |
| ---------- | ------------------------------- | ------------------------------------------------------------ |
| Toolchain  | `proto install`                 | node 26.14.0, pnpm 12.26.0, moon 2.6.0 installed             |
| Install    | `pnpm install`                  | OK, lockfile written                                         |
| Full check | `moon run app:check`            | lint, format, typecheck, test (1/1), build all passed        |
| E2E        | `moon run app:e2e`              | 1/1 passed (Chromium headless shell 159, production preview) |
| Dev server | `pnpm exec vite` + HTTP request | served `index.html` on :5173                                 |

Re-verified after moving the app into `app/` and the docs into `docs/` (same day): starting with no `app/node_modules` and no `.moon/cache`, `moon run app:check` installed dependencies and passed all 6 tasks; `moon run app:e2e` passed 1/1.

Notes:

- Right after the move, one run failed because `.moon/cache` was stale; clearing the cache fixed it. Clear `.moon/cache` if tasks fail with missing modules after a restructure.

- moon 2.3.5 failed with pnpm 12 (looked for `pnpm.cjs`; pnpm 12 ships a native exe). Pinned moon 2.6.0, which works.
- On Windows, moon task output contains harmless `#< CLIXML` PowerShell progress lines.
- TypeScript is pinned to 6.0.3 because typescript-eslint 8.74 supports `<6.1`.

## Not yet verified

- Anything on Hamza's Legion (demo machine).
- WebGL2 / GPU behaviour, webcam: no 3D code exists yet.
- Branch protection: not configured (private repo; see the T0 handoff).

## Gate results

- Vertical-slice gate (Day 2): not run.
- Gesture gate (Day 2): not run.
