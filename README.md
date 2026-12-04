# LumaLab

An adaptive hands-on studio for learning light and materials: a guided real-time 3D web app for the CS-337 Human Computer Interaction and Computer Graphics project (Ahsan Adil, Hamza Malik, Maheen Munir).

**Current state:** repository scaffold only. The studio is not implemented yet. See `docs/STATUS.md` for what actually works.

## Setup

Requirements: [proto](https://moonrepo.dev/proto) (it installs the pinned Node, pnpm and moon from `.prototools`) and Git.

```sh
proto use                                # installs node 26.14.0, pnpm 12.26.0, moon 2.6.0
pnpm install
pnpm exec playwright install chromium    # once, for e2e tests
```

## Commands

| Command              | What it does                                                    |
| -------------------- | --------------------------------------------------------------- |
| `moon run app:dev`   | Dev server at http://localhost:5173                             |
| `moon run app:check` | lint + format check + typecheck + unit tests + production build |
| `moon run app:e2e`   | Builds, serves on :4173 and runs the Playwright smoke tests     |
| `moon run app:build` | Production build into `dist/`                                   |

The same scripts are available through `pnpm <script>` (see `package.json`).

## Docs

- `PROJECT_CONTEXT.md`: product scope and decisions
- `docs/ARCHITECTURE.md`: module contracts
- `docs/PLAN.md`: tickets
- `docs/STATUS.md`: verified progress
- `CONVENTIONS.md`: commits, branches, PRs, docs
- `AGENTS.md`: rules for AI agents working in this repo
- `docs/proposal/`: project proposal draft
