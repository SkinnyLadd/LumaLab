# LumaLab

An adaptive hands-on studio for learning light and materials: a guided real-time 3D web app for the CS-337 Human Computer Interaction and Computer Graphics project (Ahsan Adil, Hamza Malik, Maheen Munir).

**Current state:** repository scaffold only. The studio is not implemented yet. See `docs/STATUS.md` for what actually works.

## Layout

| Path        | Contents                                                                        |
| ----------- | ------------------------------------------------------------------------------- |
| `app/`      | The web app (Vite + React + TypeScript + three.js), its configs and tests       |
| `docs/`     | Project context, conventions, architecture, plan, status, proposal              |
| `AGENTS.md` | Rules for AI agents (Codex reads it here); `CLAUDE.md` is Claude Code's pointer |
| `.prototools`, `.moon/` | Pinned toolchain (Node, pnpm, moon) and moon workspace              |

## Setup

Requirements: [proto](https://moonrepo.dev/proto) (it installs the pinned Node, pnpm and moon from `.prototools`) and Git. Run from the repo root:

```sh
proto use                                          # installs node 26.14.0, pnpm 12.26.0, moon 2.6.0
moon run app:check                                 # installs dependencies on first run, then lint/test/build
cd app && pnpm exec playwright install chromium    # once, for e2e tests
```

## Commands (from the repo root)

| Command              | What it does                                                    |
| -------------------- | --------------------------------------------------------------- |
| `moon run app:dev`   | Dev server at http://localhost:5173                             |
| `moon run app:check` | lint + format check + typecheck + unit tests + production build |
| `moon run app:e2e`   | Builds, serves on :4173 and runs the Playwright smoke tests     |
| `moon run app:build` | Production build into `app/dist/`                               |

Inside `app/`, the same scripts are available as `pnpm <script>` (see `app/package.json`).

## Docs

- `docs/PROJECT_CONTEXT.md`: product scope and decisions
- `docs/ARCHITECTURE.md`: module contracts
- `docs/PLAN.md`: tickets
- `docs/STATUS.md`: verified progress
- `docs/CONVENTIONS.md`: commits, branches, PRs, docs
- `docs/proposal/`: project proposal draft
