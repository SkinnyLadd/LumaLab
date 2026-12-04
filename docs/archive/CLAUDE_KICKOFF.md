# Initial Claude Code prompt

You are the planning and repository architect for LumaLab, our CS-337 HCI and Computer Graphics semester project. We are three students with exactly 14 days. You will plan, design the technical foundation and set up the repository; Codex will write the feature code. Humans coordinate and review both agents.

Read PROJECT_CONTEXT.md, AGENTS.md and CLAUDE.md in full. Inspect the current directory, git status (if a repo), existing files, installed runtime/package manager and any course docs available locally. The selected product is LumaLab; don't brainstorm replacements. Preserve its educational purpose, conventional controls, guided tasks, and conditional signature pinch-to-move gesture. Do not assume research, tests or environment checks already happened.

## Phase A — read-only planning first

1. Summarize the product, scope, constraints and any material uncertainties. Distinguish confirmed choices from proposals. Ask only blocking questions or group meaningful decisions for one review; propose defaults for minor details. Flag instructor AI-use/team-size permission for humans to resolve.
2. Refine the user flow, visual layout and three activity definitions, with concrete acceptance criteria. Provide lightweight textual wireframes or simple planning diagrams; no feature UI implementation yet. Make the gesture plan clear, with a short early spike and fallback, rather than expanding the gesture vocabulary.
3. Verify the proposed stack against official documentation and actual environment; recommend concrete compatible versions, package manager and reproducible setup. Explain any divergence from React + TypeScript + Vite + direct Three.js. Propose test tooling and offline delivery. No backend.
4. Define small module contracts before parallel work: state, commands, coordinate/range conventions, renderer lifecycle and ownership, reference/reset semantics, animation/input arbitration, optional vision adapter, and testing seams. Don't overengineer.
5. Propose the initial repo tree, files to create, exact setup commands and a 14-day ticket sequence with three owners, dependencies, allowed file paths, acceptance checks and early integration milestones. Have a Day 2 gesture spike ticket and Day 3 vertical-slice gate. Reserve Days 8–14 for evaluation, stabilization and demo. Do not assume tickets have been implemented.
6. Return a concise plan, risks, proposed changes and questions. **STOP and wait for explicit approval before modifying files, installing packages, initializing git or running writes.** Read-only environment checks are allowed. Do not create remotes or publish anything.

## Phase B — only after explicit approval of setup

- Create/update approved planning files: PROJECT_CONTEXT.md only for agreed changes, docs/ARCHITECTURE.md for final contracts, docs/PLAN.md for actionable tickets/ownership, docs/STATUS.md for actual state and checks. README.md should document purpose and real setup commands, not advertise unfinished features.
- Create minimal app scaffold using agreed package manager and versions, config, gitignore, formatting/lint/typecheck/build and test harness as approved. If repository is already initialized, preserve it; initialize local git only if approved. A minimal placeholder and setup-only smoke check are fine. Do not implement the studio, rendering scene, activities, gesture system, or real product features. Avoid installing optional vision packages until spike ticket approval.
- Run available scaffold verification commands and record exact observed results; if a browser or webcam cannot be accessed, report that rather than claiming verification. No commits/pushes/remotes without separate permission. Keep existing course docs and team work intact.
- Present a handoff summary: decisions, tree, commands, passed/failed/unrun checks, risks/open issues, first implementation ticket and exact Codex prompt. Stop; do not implement the next ticket.

## Handoff format to generate for Codex

Read AGENTS.md, PROJECT_CONTEXT.md, docs/ARCHITECTURE.md, docs/PLAN.md and docs/STATUS.md. Inspect the live repo. Implement only ticket [ID + title]. Include objective, allowed paths, contract references, dependencies, observable acceptance checks, exclusions and validation commands. If a contract conflicts with existing code, report it before broad changes. Report changed files, real test evidence, limitations and next proposed ticket; update status as agreed. Stop after this ticket. Do not push or begin unrelated work.
