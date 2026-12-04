# Conventions

## Commits

`type(scope): description` — imperative, lower case, no trailing period.

- Types: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `style`, `build`, `ci`, `chore`.
- Scopes: `domain`, `store`, `graphics`, `shading`, `ui`, `input`, `gesture`, `tutor`, `app`, `e2e`, `docs`, `repo`, `deps`, `scaffold`.
- Example: `feat(graphics): add bounded orbit camera and reset view`.
- Agent-authored commits end with the agent's `Co-Authored-By` trailer.

## Branches

`type/name` in kebab case, using the commit types: e.g. `feat/t2-renderer-greybox`, `fix/shadow-target-check`, `docs/eval-script`. Include the ticket ID when there is one.

## Pull requests

- Default flow: branch → PR to `main` → human review → merge. Ahsan reviews and merges.
- **Merge method: normal merge commit.** Squash or rebase only when explicitly specified or suggested for that PR.
- Merge commit title uses the commit format with the PR number, e.g. `feat(graphics): merge T2 renderer greybox (#2)`, with a short body summarising the change and the review evidence.
- Direct commits to `main` are allowed only for low-risk, non-blocking changes (typo fixes, `STATUS.md` updates, small doc corrections). Anything touching code, config or dependencies goes through a PR.
- PR title uses the commit format. Fill in the template: ticket, what/why, verification evidence, unverified paths, docs updated.
- One ticket per PR. Keep diffs focused; no unrelated formatting.
- Delete the branch after merge.

## Completeness and honesty

- Features are implemented completely or not at all. No half-written code, placeholder features or UI that promises something that doesn't work.
- Reports and PR descriptions state only what was actually run and observed. Unverified things are listed as unverified.

## Documentation

Every PR updates the docs it affects, in the same PR:

- `docs/STATUS.md` — always (ticket state, verification evidence).
- `docs/ARCHITECTURE.md` — if a contract changed (requires team approval first).
- `docs/PROJECT_CONTEXT.md` — if agreed scope changed.
- `docs/PLAN.md` — if tickets were split, reordered or cut.
- `README.md` — if setup or commands changed.

## Toolchain

- Versions pinned with proto (`.prototools`: Node, pnpm). Run `proto use` once to install them.
- Tasks run through moon: `moon run app:<task>`. Package manager is pnpm, and the lockfile is committed.
- If Python is ever needed: conda (preferred) or a uv-managed venv, pinned and documented. None is needed currently.
