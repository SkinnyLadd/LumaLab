# LumaLab — Ticket plan

Owner: Codex unless marked. One ticket per branch/PR (`docs/CONVENTIONS.md`). **Code paths below are relative to `app/`.** Every ticket must pass `moon run app:check`, update `docs/STATUS.md`, and follow the contracts in `docs/ARCHITECTURE.md`. "Allowed paths" are where the ticket may write. Touching anything else needs a note in the PR explaining why.

Parallelism: T2 starts once T1 is merged (it builds on T1's state, scene and geometry modules). T5a can run in parallel with T2/T3. T4, T5b and T6 can run in parallel after T3. When T4 and T6 run in parallel, each puts its work in new files. Their edits to the shared files `StudioRenderer.ts` and `App.tsx` stay small, and Claude resolves any overlap at merge.

Delegation: Claude dispatches implementation tickets to Codex through the Codex plugin. Codex implements and tests in a ticket worktree. Claude reviews, then commits, pushes and opens the PR. The workflow, PR template and merge rules are otherwise unchanged.

| ID  | Title                                                                 | Day | Deps                        |
| --- | --------------------------------------------------------------------- | --- | --------------------------- |
| T0  | Repo foundation (Claude)                                              | 1   | —                           |
| T1  | Domain core + store                                                   | 1   | T0                          |
| T2  | Renderer greybox                                                      | 1   | T1                          |
| T3  | UI shell, controls, keyboard, Explore → vertical-slice gate           | 2   | T1, T2                      |
| T5a | Gesture spike + gate                                                  | 2   | T1                          |
| T4  | Shading models, finishes, light types                                 | 3   | T2                          |
| T6  | Challenges, reference preview, resets, light sweep                    | 3   | T3                          |
| T5b-1 | Gesture hardening + retest                                          | 5   | T5a                         |
| T5b-1.1 | Pinch reliability fix for the development prototype | 5 | T5b-1 |
| T5b-2 | Optional studio hand control | 5 | T5b-1.1, T11, scope override |
| T5c | Deliberate studio gesture vocabulary | 5 | T5b-2, scope override |
| T7  | Tutor: learner model, hints, adaptive tolerance, misconceptions       | 4   | T6                          |
| T8a | Frustration-aware help, a11y, perf, offline                          | 4   | T7                          |
| T8b | Redesign (direction E) + onboarding                                   | 4   | T8a                         |
| T8c | Contextual teaching cues                                              | 4   | T8b                         |
| T10 | Landing page → freeze                                                 | 4   | T8b                         |
| T11 | Hosting                                                               | 5   | T10                         |
| T9  | Evaluation kit + report/demo docs (Claude)                            | 4–5 | T6                          |

---

### T0 — Repo foundation (Claude)

Docs, conventions, proto/moon/pnpm toolchain, Vite + React + TS placeholder, ESLint/Prettier, Vitest + Playwright smoke, GitHub repo. No product features.

### T1 — Domain core + store

- **Goal:** state types, defaults, scene layout data, commands, reducer with arbitration and mode semantics, geometry helpers (`lightPosition`, `angleDiff`, `shadowPoint`), `CHALLENGE_SETUPS` data, external store + `useStudio` hook.
- **Allowed:** `src/domain/**`, `src/store/**`.
- **Contracts:** ARCHITECTURE §3–6 and the T1 part of §8 (`ChallengeSetup`, `CHALLENGE_SETUPS`, `shadowPoint`).
- **Acceptance:** unit tests cover: every command; azimuth wraparound (e.g. 350 + 20 → 10); elevation/intensity clamps; arbitration rules 1–5; `resetView` only bumps the token; `setMode` / `resetChallenge` apply the challenge start state (and are no-ops where §5 says so); the `shadowTarget` solution light lands inside the target and the start light does not; `setReferencePreview` doesn't mutate light/surfaces; `angleDiff` edge cases (±180); `shadowPoint` for spot/point and directional, including near-horizontal light; store subscribe/unsubscribe and selector stability.
- **Excludes:** challenge titles/instructions/checks and `checkChallenge` (T6); gesture commands (T5); any UI or three.js; new dependencies.

### T2 — Renderer greybox

- **Goal:** `StudioRenderer` with three objects on a platform, ground, main spotlight + ambient/hemisphere fill, shadows, light marker, selection outline (non-colour cue: outline + label handled by UI), bounded OrbitControls, click-pick, `viewResetToken` reset, resize/DPR cap, WebGL2-unavailable/context-lost error, full dispose. Temporary dev harness allowed in `src/app/` only if removed or turned into the real composition by T3.
- **Allowed:** `src/graphics/**`, `src/app/**`, `e2e/**`.
- **Contracts:** ARCHITECTURE §3 (scene layout, light formula), §7 (shading models arrive in T4; use `MeshStandardMaterial` for now). Consumes `src/domain/state.ts`, `scene.ts`, `geometry.ts` and the store from T1 (merged first). Includes renderer-side sweep playback: the rAF loop computes the displayed azimuth and calls `onSweepTick` (§7); the play/pause UI is T6.
- **Acceptance:** light position matches the §3 formula (unit test on a pure helper); `update()` is idempotent; pick ignores drags; dispose leaves no rAF/listeners (test with mocks); Playwright: page loads with a canvas and no console errors; manual: visuals on the T480 recorded in STATUS.
- **Excludes:** custom shaders, sweep play/pause UI and reduced-motion handling (T6), reference preview, UI panels.

### T3 — UI shell, controls, keyboard, Explore → vertical-slice gate

- **Goal:** studio layout (viewport-dominant; side panel with light direction/intensity controls, object selection list, reset view, status line; surface and light-type controls arrive with T4, which makes them actually render); keyboard bindings (arrows = nudge light, +/- = intensity, 1/2/3 = select object, R = reset view, documented in an in-app shortcuts list); loading and error states; Explore mode wired end to end.
- **Allowed:** `src/ui/**`, `src/input/keyboard*`, `src/app/**`, `e2e/**`, `index.html`, `src/styles/**`.
- **Acceptance:** everything doable by keyboard and click without dragging; visible focus; selected object named in text + outlined; displayed values match state; Playwright journey: select the cube, set the light by slider and by keyboard, reset view keeps light values. **Gate:** a teammate does select → change light → reset view without help.
- **Excludes:** challenges, sweep, tutor, gesture.

### T5a — Gesture spike + gate

- **Goal:** install `@mediapipe/tasks-vision` (pinned), bundle the model + WASM locally, `CameraAdapter`, `PinchMachine`, `OneEuroFilter`, pure calibration helper with defaults, and a dev-only spike page (`spike/gesture.html`, not part of the production build) that drives a light marker and records engage/move/release trials, FPS and inference time for the gate.
- **Allowed:** `src/input/gesture/**`, `spike/**`, `public/mediapipe/**`, `scripts/**` (asset copy script), `moon.yml` / `package.json` scripts (only to wire that script), `package.json`/`pnpm-lock.yaml` (that dependency only), `.gitignore`, `docs/STATUS.md` and `docs/ATTRIBUTION.md` (repo root).
- **Acceptance:** pinch machine and filter unit-tested with synthetic landmarks (engage/release hysteresis, re-baseline, stale-frame rejection, loss → freeze); tracks stop on disable. **Gate run by humans** on the T480 and the Legion per PROJECT_CONTEXT §3; results recorded verbatim in STATUS. Decision: proceed to T5b or cut G1.
- **Excludes:** integration into the studio UI.

### T4 — Shading models, finishes, light types

- **Goal:** team-style GLSL `ShaderMaterial` with flat/Gouraud/Phong (Blinn–Phong), PBR via standard material, matte/glossy parameters, spot/point/directional switching with consistent shadow behaviour; UI controls for shading/finish per selected object and light type.
- **Allowed:** `src/graphics/**`, `src/ui/**` (surface/light-type controls), tests.
- **Acceptance:** the three models are visibly distinct on the sphere (Gouraud highlight faceting at low tessellation vs smooth Phong); objects still cast shadows; shader maths commented; manual visual check recorded; unit tests for material-parameter mapping.
- **Ownership with T6 in parallel:** shading code goes in `src/graphics/shading/**`, and the controls go in new `src/ui/` components. `StudioRenderer.ts` changes only to create and update materials and to switch light type, and `App.tsx` only to mount the new controls.

### T6 — Challenges, reference preview, resets, sweep

- **Goal:** extend T1's challenge setups into full definitions (titles, instructions, checks) plus the `checkChallenge` command (ARCHITECTURE §8), Challenge mode UI (instructions, check button, result feedback, reset challenge), reference/current toggle, ground target marker, light-sweep play/pause controls with reduced-motion handling (renderer playback already exists from T2).
- **Allowed:** `src/domain/challenges*`, `src/domain/commands.ts` + `src/domain/reducer.ts` (the `checkChallenge` command only), `src/graphics/**`, `src/ui/**`, `src/app/**`, `src/input/keyboard*`, `e2e/**`.
- **Acceptance:** unit tests for each check (pass/fail at tolerance boundaries, wraparound); reference toggle never mutates current state; manual light input stops the sweep; Playwright: complete `matchLight` via controls.
- **Split with T4:** `reproduceSurface` can only be solved with T4's surface controls. T6 implements and unit-tests its check and reference data. The challenge picker offers only `shadowTarget` and `matchLight`, and a follow-up adds `reproduceSurface` to the picker and e2e once T4 and T6 are both merged. T6 also rounds displayed light values, since sweep ticks are fractional. It also lets global shortcuts work while a button has focus; only text-entry, range and radio controls keep their keys.

### T5b — Gesture (issue #14)

The [T5b-1 retest](https://github.com/SkinnyLadd/LumaLab/issues/16#issuecomment-7871708457) exceeded the limit on accidental engagements. The team [closed T5b-2](https://github.com/SkinnyLadd/LumaLab/issues/14#issuecomment-7871713412). On 2026-12-20 Ahsan approved T5b-2 as a specific exception to the gate and freeze after [PR #17](https://github.com/SkinnyLadd/LumaLab/pull/17). The original gate result stands.

- **T5b-1: Hardening and retest.**
  - **Goal:** an engage dwell of about 100 ms in `PinchMachine` and a `cancel()` method; confidence gating and a minimum palm size in `CameraAdapter` and `measureHand`; calibration on the spike page; the GPU delegate with a CPU fallback; a tracking-quality readout with setup advice; and removal of the unused module-loader WASM if only the classic loader runs.
  - **Allowed:** `src/input/gesture/**`, `spike/**`, `public/mediapipe/**`, `scripts/**`, `docs/STATUS.md`, `docs/ATTRIBUTION.md`, ARCHITECTURE §10.
  - **Acceptance:** unit tests cover the dwell, `cancel()`, the palm-size floor and low-confidence frames. The Legion retest is run against the original background and against a plain backdrop with front lighting. With the plain backdrop it needs at least 18/20 passes, no more than 5 accidental engages, and zero drift and jumps. Both summaries are recorded verbatim.
- **T5b-1.1 — Pinch reliability.**
  - **Goal** — Move the marker with the palm centre, confirm both opening and pinching over multiple frames, reject unreliable calibrations and distinguish accidental engagement types.
  - **Allowed** — `src/input/gesture/**`, `spike/**`, STATUS, ARCHITECTURE §10, PLAN and the gesture decision in PROJECT_CONTEXT.
  - **Acceptance** — A stationary palm with moving fingers cannot pass the movement trial. Intentional motion works at 15 and 30 Hz. Loss, release and cancellation freeze movement until a fresh open hand and pinch. Summaries show actual completed attempts and the original combined accidental count. The separate Legion retest uses the criteria above.
- **T5b-2 — Studio integration.**
  - **Goal:**
    - the `setGestureStatus` command, where engaging stops the sweep, and gesture light commands are ignored during reference preview;
    - a `gestureController` that loads MediaPipe lazily, samples with `requestVideoFrameCallback`, and stops on disable, unmount or a hidden page;
    - a `GesturePanel` that is off by default, explains privacy before the permission prompt, and has a preview, status text, calibration, a skippable practice and a fallback suggestion;
    - a light marker that changes while engaged, and a Guide entry.
  - **Approved scope** — `src/input/gesture/**`, gesture commands and reducer rules in `src/domain/**`, `src/ui/**`, `src/app/**`, marker state in `src/graphics/**`, `src/styles/**`, `studio/index.html` for local-only connections, tests and Playwright configuration. Update STATUS, ARCHITECTURE, PLAN, PROJECT_CONTEXT, ATTRIBUTION and the README.
  - **Acceptance** — Exercise input priority, calibration, gesture motion and recovery in reducer, controller, panel and renderer tests. Verify lazy loading, offline use, startup, shutdown, permission refusal and the existing journeys in Chromium. Record real-camera observations separately, including studio performance with the camera off, idle and moving the light.

### T5c — Deliberate studio gesture vocabulary (issue #20)

Ahsan approved this final post-freeze scope on 2026-12-22. Pinch remains dedicated to light positioning. The new commands only cycle values already available through conventional controls.

- **Goal** — Classify an open palm, pointing pose, thumbs up, V sign and three-finger pose from the existing hand landmarks. Map them to rearm/cancel, next object, next light type, next shading model and finish toggle respectively. Guide calibration through one verified function at a time.
- **Reliability** — A command needs at least five fresh frames spanning 500 ms. An open palm needs at least three fresh frames spanning 300 ms to arm. Tracking gaps over 150 ms reset recognition. After a command, require a one-second cooldown and another open palm. A command pose suppresses pinch immediately.
- **Allowed** — `src/input/gesture/**`, `src/test/gestureCamera.ts`, `src/ui/GesturePanel*`, `src/styles/studio.css`, `e2e/gesture.spec.ts`, STATUS, ARCHITECTURE, PLAN and the gesture decision in PROJECT_CONTEXT. No new dependency or model.
- **Acceptance** — Unit-test classification, aspect/scale independence, ambiguous poses, pinch separation, dwell, interruption, rearming, cooldown, tracking loss and step-by-step calibration. Controller tests cover all four state changes and pinch suppression. The panel explains the vocabulary. Playwright calibrates every function, drives all commands through the production controller and verifies the rendered controls. Record real-camera recognition separately.

### T7 — Tutor (+ T6 follow-up)

- **Goal:** ARCHITECTURE §9 I1 + I2. Learner model (BKT), attempt log, hint ladder, adaptive tolerance, next-challenge recommendation, the three misconception rules, persistence + "forget me", tutor panel UI. Also includes the T6 follow-up: add Reproduce the surface to the challenge picker with an e2e journey, disable the Light type and Surface controls while the reference is shown, and update the canvas description.
- **Allowed:** `src/tutor/**`, `src/domain/**` (tutor slice, `tutorForget`/`tutorLoad`, `checkChallenge` tolerance + tutor update), `src/ui/**`, `src/app/**`, `src/styles/**`, `e2e/**`.
- **Acceptance:** unit tests: BKT update maths against hand-computed values; each misconception rule fires on a scripted log and not on a control log; tolerance tightening thresholds; hint ladder levels; recommendation choice; persistence round-trip, corrupt data and clear. UI shows why a hint, misconception or recommendation appeared. Playwright: complete Reproduce the surface via the controls; a failed check shows a level 0 hint and a second failure shows level 1.

### T8a — Frustration-aware help, accessibility, performance, offline

- **Goal:** I3 per ARCHITECTURE §9, using behaviour signals only: ≥3 failed checks within 60 s, ≥3 resets within 60 s, or 45 s idle in a challenge. The help offer is dismissible, has a cooldown and states why it appeared. Also an accessibility pass (focus order, labels, contrast, 200% zoom, reduced motion), a performance pass (dev-only FPS readout, shadow-map and DPR tuning, and the bundle-size warning) and an offline check of the production build.
- **Allowed:** `src/tutor/**`, `src/domain/**` (frustration signals and help-offer state/commands only), `src/ui/**`, `src/app/**`, `src/graphics/**` (performance only), `src/styles/**`, `vite.config.ts` (chunking only), `e2e/**`.
- **Acceptance:** frustration triggers unit-tested with a fake clock (each trigger, the cooldown and dismissal); Playwright covers the help offer and an offline reload; no console errors; accessibility fixes listed; FPS numbers recorded for the T480 by a human.

### T8b — Redesign (direction E) + onboarding

- **Goal:** apply ARCHITECTURE §12 to the studio, with no domain or behaviour changes:
  - `src/styles/tokens.css` and self-hosted fonts;
  - the 3D view as the hero, with the challenge glass bar inside it;
  - the Light panel with a `LightingPlot` wheel (`role="slider"`, arrows, Home/End, `aria-valuetext`, drag with any pointer) and vertical faders;
  - the Surface panel;
  - a header with the mode switch, a Progress pill that opens the mastery details, and Guide;
  - the dark set and warm floor light in the renderer (colour constants only);
  - a dismissible three-step onboarding that can be reopened from Guide.
- **Allowed:** `src/styles/**`, `src/ui/**`, `src/app/**`, `src/input/keyboardShortcuts.ts`, `src/graphics/createStudioScene.ts` and `src/graphics/shading/lightParameters.ts` (colours/fill only), `e2e/**`, `index.html`.
- **Acceptance:**
  - Every existing journey still passes, with updated locators.
  - Plot keyboard and drag behaviour, faders and onboarding persistence are unit-tested.
  - Screenshots at 1440 px, 320 px and 200% zoom.
  - Contrast is measured.
  - The offline test passes, with fonts bundled and no remote requests.

### T8c — Contextual teaching cues

- **Goal:** pure `cueFor(state)` in `src/tutor/`. Cues are active from the second hint level (`hintLevel ≥ 1` on the latest attempt) or while a help offer shows, and they clear on a pass, `setMode` or `resetChallenge`.
  - **Renderer guidance** (`src/graphics/createGuidance.ts`): a dashed cue-colour ray from the lamp through the object to `shadowPoint` and a halo on the target (shadowTarget); a ghost marker at the reference lamp (matchLight); a sphere outline (reproduceSurface).
  - **Panels:** the relevant panel gets a cue outline and a short label ("Try turning the lamp").
  - **Announcement:** announced once.
  - **Docs:** ARCHITECTURE §9 updated.
- **Acceptance:** `cueFor` tests for triggers and clearing; renderer mocks; an e2e check that two failures show the cue and a pass hides it.

### T10 — Landing page

- **Goal:** a Vite multi-page build, with the landing page at `/` (`index.html`, `src/landing/**`, no three.js) and the studio at `/studio/`. It follows the canvas "E: Landing page": a pinned hero where the scroll position drives the sun and shadows, four feature stories, a closing line and a footer. Uses normal scrolling and respects reduced motion.
- **Acceptance:** Playwright `baseURL` and journeys use `/studio/`. A landing smoke test checks that the page loads, the CTA goes to the studio, there are no console errors and no remote requests. The landing bundle contains no three.js.

### T11 — Hosting (Claude)

- **Decision (2026-12-06):** host both pages on Cloudflare Pages (project `lumalab-studio`, https://lumalab-studio.pages.dev; `lumalab.pages.dev` was taken). The site is deployed by GitHub Actions with wrangler, using the pinned proto/moon toolchain. Merges to `main` update production, and same-repo PRs get preview deployments. The local build remains the demo-day fallback. The team will make the repository public, so the landing page keeps its Source link.
- **Files:** `.github/workflows/deploy.yml`, `app/public/_headers` and the README's Deployment section.
- **Acceptance:** the workflow passes on a PR, and the preview loads both pages with no console errors. After the merge, production serves `/` and `/studio/` over HTTPS.

**Feature freeze** after T11.

### UX — Studio usability and landing page

Ahsan approved the post-freeze usability plan on 2026-12-20, after T5b-2. One PR covers the fixed workspace, challenge and tutor flow, camera-relative lighting plot, gesture cancellation, session-only Explore restore, navigation and a shorter landing page with a local render. This supersedes the T8b and T10 presentation requirements. Preserve grading, the adaptive model, camera-free controls and local-only operation. Verify the short laptop viewport, keyboard and narrow reflow alongside all three challenges.

#### Deferred ideas for possible future work

These are outside the exception. Neither is scheduled.

- **Drag the lamp in the 3D scene.** Revisit if users still try to grab the marker after the dial and orbit guidance changes. Limit picking to the marker, prevent competing orbit input, handle pointer cancellation and keep equivalent keyboard and dial controls.
- **Interactive landing preview.** Revisit if a static render fails to communicate what students can change. A keyboard-accessible range could step through locally rendered lighting positions. Preserve reduced motion and keep three.js and camera assets off the landing page.

### T9 — Evaluation kit + report/demo docs (Claude)

Usability script, consent text, task sheet, results template, report outline with CLO traceability, attribution list, demo script.

- **Gesture evaluation** — Compare positioning the same light with hand control and conventional controls. Alternate which method participants try first. Use a plain backdrop and front lighting, calibrate first, and record success, time, unintended grabs, corrections and comfort. Keep development trials separate from participant data. Allow camera-free participation.
- **Report** — Include the failed gate, changes, measured retest results and the integration decision. Distinguish synthetic evidence from observed use.
- **Demo** — Demonstrate the optional pinch in the studio. Keep the plot, faders and keyboard available throughout.
