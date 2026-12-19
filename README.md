# LumaLab

An adaptive hands-on studio for learning light and materials: a guided real-time 3D web app for the CS-337 Human Computer Interaction and Computer Graphics project (Ahsan Adil, Hamza Malik, Maheen Munir).

The landing page introduces the studio. In the studio, you can move the light, compare shading and finishes, and try challenges with an adaptive tutor. See `docs/STATUS.md` for verified progress.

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
| `moon run app:dev`   | Serves both pages in development                               |
| `moon run app:check` | lint + format check + typecheck + unit tests + production build |
| `moon run app:e2e`   | Builds, previews and runs the Playwright tests for both pages  |
| `moon run app:build` | Production build into `app/dist/`                               |

| Server | Landing page (`/`) | Studio (`/studio/`) |
| --- | --- | --- |
| Development with `moon run app:dev` | [Landing](http://localhost:5173/) | [Studio](http://localhost:5173/studio/) |
| Preview after `moon run app:build`, then `pnpm preview` from `app/` | [Landing](http://localhost:4173/) | [Studio](http://localhost:4173/studio/) |

Individual scripts are available inside `app/` as `pnpm <script>`. See `app/package.json`.

## Optional hand control

In the studio, open **Hand control** below the settings and choose **Enable camera**. Use a desktop browser on localhost or HTTPS. Allow camera access, then calibrate with an open hand followed by a pinch. A plain background and light from the front help tracking.

Open your hand until ready. Pinch your thumb and index finger together, then move your hand sideways to rotate the light or up and down to change its height. Open your fingers to leave the light in place. The plot, faders and keyboard remain available if tracking is difficult or you decline permission.

The camera starts off. The model runs locally. Video and hand landmarks are never saved or uploaded. Choosing **Stop camera** or hiding the page stops the camera and clears calibration. Collapsing the setup keeps the camera running.

## Deployment

The site is a static build, with nothing running on a server. `.github/workflows/deploy.yml` installs the pinned toolchain, runs `moon run app:check`, and uploads `app/dist/` to the Cloudflare Pages project `lumalab-studio`:

- Merges to `main` update production at https://lumalab-studio.pages.dev.
- Each same-repo pull request gets a preview deployment named after its branch, linked from the PR's checks.

The workflow needs two repository secrets: `CLOUDFLARE_API_TOKEN`, a token with the Account → Cloudflare Pages → Edit permission, and `CLOUDFLARE_ACCOUNT_ID`. Response headers live in `app/public/_headers`.

Offline fallback (for example on demo day): run `moon run app:build`, then `pnpm preview` from `app/`, and open http://localhost:4173/.

## Docs

- `docs/PROJECT_CONTEXT.md`: product scope and decisions
- `docs/ARCHITECTURE.md`: module contracts
- `docs/PLAN.md`: tickets
- `docs/STATUS.md`: verified progress
- `docs/CONVENTIONS.md`: commits, branches, PRs, docs
- `docs/proposal/`: project proposal draft
