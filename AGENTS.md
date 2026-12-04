# LumaLab — shared agent instructions

## Read before work

- `docs/PROJECT_CONTEXT.md` (scope), `docs/ARCHITECTURE.md` (contracts), `docs/PLAN.md` (tickets), `docs/STATUS.md` (real state), `docs/CONVENTIONS.md` (git/PR/docs rules). The web app lives in `app/`; code paths in the docs are relative to it. Inspect the live repo and `git status`. If a file is missing, report it; don't invent progress.
- Conflicting requirements: flag them, don't silently resolve them. A ticket is the authorised unit of work, not permission to expand the product.

## Roles

- **Claude Code:** planning, architecture, repo foundation and tooling, reviews, docs, evaluation materials, ticket prompts.
- **Codex:** implements application features, their tests and fixes, one ticket at a time.
- **Humans:** Ahsan Adil reviews and merges PRs and drives the agents; the team decides scope.

## Rules

- Implement only the assigned ticket. Don't start the next ticket automatically. No new features, packages, abstractions or services without a concrete approved need.
- **Complete or absent:** a feature ships fully working or not at all. No stubs presented as features, no TODO-shaped half code, no UI for things that don't work.
- **Honest reporting:** report only commands actually run and results actually observed. Say explicitly what was not verified (e.g. webcam, GPU, browser visuals). Never fabricate test or study results.
- Core must work without a camera. Gesture work is conditional on the Day 2 gate. No webcam uploads or storage.
- No pushes to `main`, force pushes, destructive git operations, remote/settings changes or credential handling without explicit human authorisation. Opening a PR from a feature branch is the normal flow.
- Feature freeze is at the end of Day 4. After that: fixes, evaluation, docs and release only.

## Engineering

- Small, typed TypeScript modules; pure domain/tutor logic; semantic HTML; local assets. Renderer owns three.js objects; UI and input only dispatch commands. One state owner, one animation loop; dispose all resources.
- Use the pinned toolchain (proto + moon + pnpm). Run tasks via `moon run app:<task>`. Don't change dependency versions casually; verify version-sensitive APIs against official docs.
- Test behaviour. Every ticket adds or updates tests for what it delivers. Run `moon run app:check` (and `app:e2e` where relevant) before opening a PR.
- Explain nontrivial graphics, gesture and tutor logic in comments/docs well enough for students to defend. Attribute external code, assets, models and AI contributions.

## Handoff

- Before work: objective, plan, assumptions, risks.
- After work: files changed, behaviour delivered, verification evidence (exact commands + results), unverified paths, known limitations, suggested next ticket. Update `docs/STATUS.md` and any affected docs **in the same PR**.
