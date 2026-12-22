# LumaLab — Status

Only observed facts. Update in every PR.

## Current state (2026-12-23)

- **T0 Repo foundation: done** (Claude, committed directly to `main` as the bootstrap, per team decision).
- **T1 Domain core + store: merged in PR #1.** Includes scene and challenge setup data, light and shadow geometry, command arbitration, and the external store with a React selector hook.
- **T2 Renderer greybox: merged in PR #2** (reviewed by Claude: `app:check` 57/57 and `app:e2e` 2/2 re-run with the moon cache off; headless-Chromium screenshots checked). The app opens a full-viewport studio with three primitives, a spotlight and marker, shadows, bounded orbit and zoom, and click selection. The renderer handles camera resets and time-based sweep playback from the store.
- **T3 Explore studio: merged in PR #3** (reviewed by Claude: `app:check` 85/85 and `app:e2e` 3/3 re-run with the moon cache off; headless-Chromium screenshots checked at desktop width and 200% zoom).
- **T5a Gesture spike: merged in PR #4** (reviewed by Claude: `app:check` 82/82 and `app:e2e` 2/2 with the cache off). After merging `main` into the branch, the combined suite passed 110/110 in 4 of 5 runs and e2e passed 3/3. In the remaining run, `app:test` exited with code 1 after reporting 34 tests from 6 files, and that failure did not reproduce. T5b-1 subsequently removed the unused module-loader assets.
- Proposal draft: `docs/proposal/LumaLab_Proposal.docx` (title page + 3 pages, TNR 12, single spacing; page count checked by exporting through MS Word). **Team must rewrite it in their own words before submitting** (brief: >5% GenAI → −5).
- Gate runs are tracked in issue #5. On the T480, Ahsan reported an average of about 15 FPS on the gesture page, said the tracking felt smooth enough and found nothing else wrong. Hamza's Legion run failed the gate on reliability (see Gate results). The UI is functional but plain, so a UI and UX refinement pass is planned.
- **T4 Shading models, finishes and light types: merged in PR #6** (reviewed by Claude: `app:check` 124/124 and `app:e2e` 4/4 re-run with the moon cache off; SwiftShader screenshots inspected).
- **T6 Challenges, reference preview, resets and sweep: merged in PR #7** (reviewed by Claude: `app:check` 154/154 and `app:e2e` 7/7 re-run with the cache off after merging T4 in; merged-build screenshots checked).
- **T7 Adaptive tutor and T6 follow-up: merged in PR #8** (reviewed by Claude: `app:check` 185/185 and `app:e2e` 8/8 re-run with the moon cache off; BKT values in the screenshots checked by hand). The tutor tracks mastery, escalates hints, adapts light tolerances, flags three attempt patterns, and recommends the next challenge. Reproduce the surface is playable from the picker.
- **T8a Frustration-aware help, accessibility, performance and offline: merged in PR #9** (reviewed by Claude: `app:check` 218/218 and `app:e2e` 10/10 re-run with the moon cache off. The first re-run failed lint only because Codex had left a stray build copy in the ignored `app/e2e/test-results/`; it passed after that copy was deleted).
- **T8b Redesign (direction E) and onboarding: merged in PR #10** (reviewed by Claude: `app:check` 226/226 and `app:e2e` 11/11 re-run with the moon cache off; screenshots and the lighting plot's azimuth mapping reviewed).
- **T8c Contextual teaching cues: merged in PR #11** (reviewed by Claude: `app:check` 251/251 and `app:e2e` 12/12 re-run with the moon cache off; cue logic and screenshots reviewed).
- **T10 Landing page and two-page build: merged in PR #12** (reviewed by Claude: `app:check` 254/254 and `app:e2e` 17/17 re-run with the moon cache off after merging T8c; hero screenshot and scroll wiring reviewed). The landing page is at `/` and the studio at `/studio/`.
- **T11 Hosting: merged in PR #13. Live at https://lumalab-studio.pages.dev** (landing `/`, studio `/studio/`), deployed by GitHub Actions to Cloudflare Pages. On 2026-12-06 Claude checked production and the PR preview in headless Chromium. Both pages returned 200 with no console or page errors and no off-origin requests, `_headers` was applied, and the studio canvas rendered. The first CI run failed because moon needs the base branch, and it passed with a full-history checkout. Wrangler 4.108+ redirects AI-agent `pages` commands for new projects to Workers, so the project was created with `--force`. An interrupted first attempt left nothing behind, as checked through the Cloudflare API. **Feature freeze is now in effect.** On 2026-12-06 the team made T5b the one exception (issue #14).
- Known nit: when the first-visit guide opens, its heading shows a focus rectangle (programmatic focus).
- Tooling flake: on Windows, moon twice reported "Failed to kill child process" and failed a task (`app:test` once, `app:build` once). Both passed on an immediate re-run, and the same commands run directly passed. CI on Linux has not shown it.
- **T5b-1.1 — Pinch reliability** merged in [PR #17](https://github.com/SkinnyLadd/LumaLab/pull/17) at `a7bed17`. Its real-camera retest is pending.
- **T5b-2 — Studio hand control** merged in PR #18. On 2026-12-20 Ahsan approved an exception to the gesture gate and freeze. The earlier [Legion results](https://github.com/SkinnyLadd/LumaLab/issues/16#issuecomment-7871708457) and [decision to cancel](https://github.com/SkinnyLadd/LumaLab/issues/14#issuecomment-7871713412) remain part of the record.
- **T5c — Deliberate studio gesture vocabulary:** PR #21 merged at `097fc03` for [issue #20](https://github.com/SkinnyLadd/LumaLab/issues/20). PR #22 adds camera navigation and the nine-step workspace. Ahsan approved this final post-freeze scope on 2026-12-22.

## Gesture workspace follow-up ([PR #22](https://github.com/SkinnyLadd/LumaLab/pull/22))

During setup the viewport names the pose. Once ready, it shows the mapped action immediately, such as **Gesture : Light control** for pinch and **Gesture : Shape change** for pointing. The panel reports when the command fires. The hand panel centers a larger preview and provides an information button for all nine mappings, including pinch. Escape closes the dialog and returns focus.

Show an open palm for 300 ms, then hold a fist for 500 ms. Move horizontally or vertically to orbit. Release to stop. The first position anchors the drag. Small movements accumulate until they exceed the jitter threshold, and large steps are capped. Tracking loss clears the anchor. After rearming, hold index and pinky (rock sign) to zoom in, or thumb and pinky (shaka) to zoom out. Zoom steps are reciprocal and bounded by the scene camera limits. Allow one second between commands before rearming. Calibration now checks all nine poses. Steps 7–9 verify a closed fist, rock sign and shaka without moving the camera. The centered preview scales from 13 to 19 rem, limited by panel width.

Codex ran TypeScript, ESLint, Prettier, Vitest (334/334) and Playwright with a production build (18/18). Moon could not locate its pinned pnpm executable locally. The browser journey uses synthetic landmarks. Ahsan subsequently confirmed final gesture testing and approved both PRs on 2026-12-23. Quantitative reliability and device benchmarks remain undocumented.

During review, Codex reproduced a selection change behind Gesture information. PR #22 now blocks incoming frames there and preserves calibration progress. The added production-browser regression covers both Escape and the close button. On Windows with proto first on PATH, `moon run app:check` passed lint, formatting, types, 334 tests and the production build. `moon run app:e2e -- --workers=2` passed all 18 Chromium journeys. The dialog fix was tested with synthetic frames.

## T5c — Deliberate studio gesture vocabulary

The consolidated implementation, commit, verification and manual-test record is in [T5C_GESTURE_HANDOFF.md](T5C_GESTURE_HANDOFF.md).

Pinch-and-move still positions the light. After showing an open palm, hold pointing to select the next existing object, thumbs up to select the next light type, a V sign to select the next shading model, or three raised fingers to toggle matte/glossy on the selected object. Commands use the existing MediaPipe landmarks and domain commands; no model or dependency was added. The original six steps verify open palm, pinch and four commands, while only open/pinch samples personalize thresholds. The panel explains every mapping and reports pending and completed commands.

### Automated verification

- Direct full-tree TypeScript, ESLint and Prettier checks exited 0. `node node_modules/vitest/vitest.mjs run` passed 327 tests in 33 files. The production Vite build completed with 84 transformed modules.
- `node node_modules/@playwright/test/cli.js test --workers=2` passed all 18 Chromium journeys against the production build. The deterministic camera seam completed all six calibration steps, exercised object, light-type, shading and finish gestures through the production controller, then rechecked pinch motion, keyboard takeover, reference pause, Tutor flow and shutdown. The real local MediaPipe runtime test also passed.
- `moon run app:check` could not start the task graph on this Windows environment: proto installed the pinned Node 26.14.0 but its pnpm 12.26.0 tool directory lacked `bin/pnpm.cjs`. The same lint, format, typecheck, test and build gates were run directly with the locked app dependencies under the system Node 26.1.0. pnpm reported the engine mismatch during the Playwright production build.

### Verification pending at the time of PR #21

- Real-hand recognition of the four command poses, comfort, false commands, handedness and performance on the Legion and T480 remain unverified. The synthetic tests establish state-machine behaviour, not physical-camera accuracy. The historical pinch gate results remain unchanged.

## UX — Studio usability and landing page

Ahsan approved this post-freeze ticket on 2026-12-20. The implementation keeps the scene, task, first hint and settings together on desktop. Choose Light or Surface to edit, use the camera-relative Direction dial, compare in Reference and return to Current to check. The sphere starts selected. The in-memory Explore snapshot survives switching tasks. Tutor shows estimated mastery and confirms resets. All task entry paths use the gesture controller. The landing page shows a local capture of the project's own renderer. The two deferred interactions and their review criteria are in [PLAN.md](PLAN.md#deferred-ideas-for-possible-future-work).

- **Local checks.** `$env:VITEST_MAX_WORKERS='4'` followed by `moon run app:check` passed lint, formatting, typechecking, build and 307 unit/component tests. The first unrestricted run had worker startup timeouts.
- **Browser checks.** `moon run app:e2e -- --workers=2` passed 18 Chromium journeys. They cover all challenges, camera-free operation, orbit/reset, layout bounds, simulated grips, the real local tracking runtime with a fake camera, offline requests and navigation. The retired illustration and scroll tests were replaced by render, home and workspace checks.
- **Visual inspection.** Headless Chromium with software WebGL. At 1280×600 the Surface choices and pass explanation fit alongside the scene. At 1366×650 the third hint and help actions fit. At 320 and 390 px the compact picker and help actions remain reachable. Very short windows allow document scrolling.
- **Open verification.** Real webcam reliability, physical T480 and Legion performance, screen readers, browser zoom at 200% and participant outcomes remain unverified. Recheck on the evaluation machines before T9. This work does not change the historical gesture gate result.
- **Attribution.** Codex implemented and tested these changes using the local walkthrough and Claude's supplied review. The landing image was captured from the existing LumaLab scene with no webcam input.

## T5b-2 — Optional studio hand control

Open `/studio/` and open **Hand control** below the tabs and choose **Enable camera**. Choose calibration or defaults. An open hand arms the grip. Pinch and move the palm to change direction and height. Opening the fingers holds the lamp in place. The practice tip can be skipped. Manual light input releases a grip, and Guide, Tutor and the reference preview suspend control. Disabling hand control or hiding the page ends the camera session. The proposal anticipated adapting calibration across visits. The implemented thresholds last only for the current session.

### Automated verification

- With Moon caching disabled and two Vitest workers, `moon run app:check` completed all seven tasks and passed 305 tests in 32 files. `moon run app:e2e -- --workers=2` passed all 20 Chromium tests, including three new gesture journeys. An earlier run timed out polling the live video track after five seconds. The real SDK test now allows 30 seconds for each assertion on software rendering.
- The initial production studio JS and CSS grew from 857,069 to 875,483 decoded bytes in local Chromium. The camera adapter and SDK chunk, model and WASM loaded only on enable. The diagnostic spike remains outside the production pages.

### Independent checks

- On the development server (`moon run app:dev -- --port 5188`), a temporary Chromium test supplied synthetic hand frames to the real controller, reducer and renderer. It calibrated the two poses, observed no movement from a stationary release, and verified keyboard takeover, tracking expiry, Guide and preview interruption, and challenge reset. In Match the reference light, the hand input reached a displayed 300° azimuth and 30° height. Setting brightness to 1.4× by keyboard then produced a pass.
- On a local production build, headless Chromium used the real MediaPipe runtime with simulated video and software rendering. The studio loaded the local model and classic WASM on request. The simulated feed without a hand triggered calibration recovery. Switching off and simulating a hidden tab each ended the video track. On return the camera stayed off. A simulated denial left keyboard control working. The page policy blocked SDK metrics. No off-origin requests or uncaught page errors were observed.
- Inspected the interface at laptop width, a narrow viewport and with forced colours. Checked for horizontal overflow at 1366, 1120, 680 and 420 CSS pixels. Review found a misleading switch state after denial and premature grip instructions before setup. Sol corrected both and Codex rechecked the flows in Chromium.

### Remaining hardware observations

- Repeat both 20-trial development runs below on the Legion. Keep the two summaries separate from studio observations.
- In the studio, record browser and revision, calibration attempts, ease of fine positioning, accidental grabs, drift, and any jump when the hand returns still pinched. Try a challenge, preview, conventional takeover, repeated toggles, poor lighting and leaving the page.
- Compare the development sweep FPS with the camera off and on without a grip. The FPS badge only measures sweep playback. For active movement measure draw cadence separately from inference frequency, since engaging stops the sweep. Use the Legion at 1080p and the T480 if available. Physical camera reliability, hardware FPS and comfort remain unverified.
- T9 can compare the same positioning task with conventional and hand controls, alternating the order. Keep the camera optional and the conventional demo available.

## T5b-1.1 — Pinch reliability

The spike now tracks palm translation while using finger separation to engage and release. Stable opening and closing each require at least three frames. Calibration checks pose duration, variation and separation. The recorder shows peak motion and actual finished attempts. Flag only an unintended first grab. The recorder automatically counts extra grabs in a trial and grabs between trials. Their sum with the manual flags is the historical accidental engagement metric.

### Verification before hardware retest

GPT-6.2 Sol implemented the change and regression tests. Codex reviewed the diff and independently replayed the original failure.

- `moon run app:test -- src/input/gesture --maxWorkers=2` passed all 47 gesture tests. With Moon caching disabled and two Vitest workers, `moon run app:check` passed all seven tasks, including 276 tests. `moon run app:e2e -- --workers=2` passed all 17 Chromium tests.
- At 25 Hz with the historical 0.478/0.774 thresholds, opening only the index finger with a stationary palm moved the marker 5.25° on `08e7792` and incorrectly passed a trial. The same synthetic input now produced 0° and failed the movement requirement. Deliberate palm translation passed at 15, 20, 25 and 30 Hz. A smaller 0.9% horizontal translation moved the marker 1.45° to 1.51°.
- On `moon run app:dev -- --port 5187`, headless Chromium with a simulated camera and software rendering loaded local MediaPipe assets, released camera tracks on both stops and handled permission denial. Injected frames separately verified calibration, trial readiness, loss and recovery, accidental counts and the 20-trial completion rule.
- The production build contained no spike page. A search of its JavaScript bundles found no `getUserMedia` or `HandLandmarker`. Static model and WASM files remain in the public assets.
- These checks leave real-hand accuracy, physical GPU performance and webcam behaviour on both machines unverified for this revision.

### Prior Legion results and decision

Hamza tested `08e7792` with the GPU delegate. All three runs had zero recorded drift and jumps. The [original report](https://github.com/SkinnyLadd/LumaLab/issues/16#issuecomment-7871708457) also records successful checks for denial, camera unavailability, poor lighting, reacquisition and repeated starts and stops.

| Condition | Passed | Accidental engages | Page FPS | Inference median / p95 (ms) | Tracking quality |
| --- | ---: | ---: | ---: | ---: | ---: |
| A, original background | 18/20 | 34 | 131.2 | 19.2 / 23.5 | 78.9% |
| B, first controlled run | 19/20 | 28 | 133.5 | 19.2 / 23.5 | 78.9% |
| B, controlled rerun | 18/20 | 7 | 179.2 | 13.8 / 19.5 | 90.3% |

The best B run exceeded the limit of five accidental engagements. The team [cancelled studio integration](https://github.com/SkinnyLadd/LumaLab/issues/14#issuecomment-7871713412). The summaries do not identify the cause of those seven events.

### Retest on the Legion

Run `moon run app:dev` and open `http://localhost:5173/spike/gesture.html` in Chromium. Record the revision, machine, anonymous tester ID and calibration attempts. Use the original background A, then a plain backdrop with front lighting B. Reload and recalibrate for each condition.

1. Wait for the ready prompt, select **Start trial**, pinch, move at least 5°, release and move the open hand for one second. Finish all attempts, including failures.
2. Complete exactly 20 trials per condition. Copy both summaries before diagnostics. The B criteria are at least 18 passes, at most five combined accidental engagements, zero drift and zero jumps. Keep the results of each run.
3. Reload for diagnostics. Check 60 seconds of open-hand movement, five stationary releases and their peak readings, large rotations, precise corrections and loss during a pinch. Record observations separately. Report T480 results if available.

## T5b-1 — Historical implementation at `08e7792`

The dev-only gesture spike waits for 100 ms of consecutive fresh frames below the engage threshold. It freezes the marker through dwell, re-baselines on the completing frame and releases immediately above the release threshold. Cancel, hand loss and a frame gap over 150 ms disarm engagement. An open hand is required to rearm.

The adapter sets MediaPipe detection, presence and tracking confidence to 0.7. It also treats a handedness score below 0.7 or a wrist-to-middle-MCP span under 5% of the image width as a missing hand. It tries GPU first and retries on CPU if GPU model creation rejects. It reports the selected delegate and rolling tracking quality over two seconds. The spike shows setup advice below 60%.

Calibration collects 1.5 seconds of open-hand samples and 1.5 seconds of pinch samples. It uses fresh, usable hand frames and the pose medians to set the thresholds. The spike uses defaults when the samples cannot support a calibrated threshold pair. Thresholds are held in memory and can be recalibrated. The copied summary includes the condition, thresholds and their source, last successful delegate, and the share of all sampled frames that contained a usable hand.

The installed MediaPipe 1.3.0 resolver selects the classic loader and WASM with `useModule: false`, independent of the delegate. The asset script copies that pair and removes the generated module-loader pair, saving 15,273,548 bytes. File sizes and hashes are in [ATTRIBUTION.md](ATTRIBUTION.md).

| Command | Observed result |
| --- | --- |
| `gh issue view 14` | The sandbox blocked the connection to GitHub's API. Implementation followed the supplied ticket and local architecture contract. |
| `moon run app:check`, `moon run app:e2e` and `moon run app:dev -- --port 5175` (Codex sandbox) | Moon 2.6.0 exited with `app::missing_home_dir` before tasks could start. Verification used the pinned executables directly. |
| `MOON_CACHE=off moon run app:check` (Claude review, outside the sandbox) | All 7 tasks completed. Vitest passed 272/272 across 30 files. |
| `MOON_CACHE=off moon run app:e2e` (Claude review) | 17/17 Chromium journeys passed. `dist/spike` was absent, `dist/mediapipe/wasm/` held only the classic pair and notice, and no studio JavaScript asset contained `getUserMedia` or `HandLandmarker`. |
| `node node_modules/eslint/bin/eslint.js . --ignore-pattern public/mediapipe/wasm/`, `node node_modules/prettier/bin/prettier.cjs --check .` and `node node_modules/typescript/bin/tsc --noEmit` from `app/` | All three exited 0. |
| `node node_modules/vitest/vitest.mjs run --maxWorkers=2` from `app/` | 272/272 tests passed across 30 files. The initial run without a worker cap reported worker startup timeouts and one studio test timeout. |
| `node node_modules/@playwright/test/cli.js test --workers=2` from `app/` | 17/17 Chromium tests passed and Playwright exited 0. The web server built and served production using the existing dependencies after sandbox lock warnings from pnpm. The Vite preview process was stopped manually after the tests completed so the runner could finish teardown. |
| `node scripts/copy-gesture-wasm.mjs` and `node node_modules/vite/bin/vite.js --port 5175` from `app/` | Prepared the classic pair and notice and served the spike on localhost. |
| `node app/e2e/test-results/t5b1/smoke.mjs` | Headless Chromium with a fake camera and SwiftShader loaded the model, reported the GPU delegate, displayed both pose countdowns and kept defaults with an explanation. It showed the setup advice and copied the summary with condition A and 0% tracking quality. Stop cleared the preview and ended the video track. No off-origin requests or page errors. The page's content security policy blocked the SDK's telemetry attempt. |
| `Test-Path app/dist/spike` and `rg -l 'getUserMedia\|HandLandmarker' app/dist/assets -g '*.js'` | The production preview build contained the studio entry. The spike path test returned false and the bundle search returned zero matches. The only generated files in `dist/mediapipe/wasm/` were the classic pair and notice. |
| `git diff --check` | Passed. |

All three MediaPipe requests returned HTTP 200 from `http://localhost:5175`. The paths were `/mediapipe/wasm/vision_wasm_internal.js`, `/mediapipe/wasm/vision_wasm_internal.wasm` and `/mediapipe/hand_landmarker.task`. The smoke script and its output are in the ignored `app/e2e/test-results/t5b1/` directory.

The fake-camera smoke used software rendering. The SDK does not expose a model handle when `createFromOptions` rejects. The adapter closes any model it receives after its camera session was stopped. See the subsequent Legion results above.

## T10

The landing page opens at `/` and links to the studio at `/studio/`. The pinned SVG hero moves the sun and three shadows as the visitor scrolls. The four feature stories fade up once and stack at narrow widths. With reduced motion, the sun stays mid-arc and the stories are visible immediately.

| Command | Observed result |
| --- | --- |
| `moon run app:check` | All seven tasks passed, including 229/229 Vitest tests across 26 files and the production build. |
| `moon run app:e2e` | 16/16 Chromium tests passed on the production preview. The offline journey loaded both pages and both local fonts with zero off-origin requests. |
| `moon run app:dev` | Both routes returned HTTP 200 and pointed to their respective React entries. |
| Vite build with an in-memory module graph check | The landing entry and its shared React chunk contained zero three.js or studio modules. The studio loaded separate three.js core and WebGL chunks. |
| Pinned Node 26.14.0 with headless Playwright Chromium | Captured the hero at 1440 px at the start and midpoint, the first feature story and the full page at 320 px. Document width was 320 CSS px at both a 320 px viewport and actual 200% zoom at an effective viewport width of 320 CSS px. Keyboard focus on Source had a solid 2 px outline. |

Vite reported 10.07 kB (3.57 kB gzip) for the landing JavaScript entry and 52.81 kB (16.86 kB gzip) for the studio entry. Both load the 218.92 kB React chunk (68.42 kB gzip). The studio also loads 190.89 kB of three.js core (51.40 kB gzip) and 372.47 kB of three.js WebGL and controls (88.39 kB gzip). Screenshots are in the ignored `app/e2e/test-results/t10/` directory. Other browsers, screen reader speech, physical GPU performance and webcam behavior remain unverified. Codex implemented and tested T10 from the approved Direction E design.

## T8c

The studio shows contextual guidance from the second failed check or a help offer in an unsolved challenge. Light edits move the shadow ray and keep the cue active until a pass, restart or other clearing event. The cue boundary lets the reducer preserve existing tutor history while requiring a fresh trigger after a restart. The Light or Surface panel labels the targeted controls and the existing polite studio region updates the cue text once per change. The Cue outline has 9.48:1 contrast against the page. The halo is static.

The renderer uses the display snapshot for the scene and reads the real store snapshot through `getCurrentState` when it derives the cue in `update`. Reference preview hides guidance. The renderer redraws on demand and disposes the guidance with the scene.

| Command | Observed result |
| --- | --- |
| `moon run app:check` | All seven tasks passed. Vitest passed 251/251 across 27 files. Lint, format, typecheck and production build passed. |
| `moon run app:e2e` | 12/12 Chromium journeys passed. The new Shadow target journey verifies the first and second failures, the Light highlight and label, persistence through edits, clearing on pass, and zero console or page errors. |
| Pinned Node 26.14.0 with Vite preview and headless Playwright Chromium | Three screenshots captured at a 1440 × 1000 viewport with reduced motion and ANGLE SwiftShader. Zero console or page errors. |
| `git diff --check` | Passed. |

Screenshots are in the ignored `app/e2e/test-results/t8c/` directory. `shadow-target.png` shows the blue dashed ray and hit dot left of the sphere, the halo around the amber target and the highlighted direction control. `match-light.png` shows the translucent reference lamp on the left and its faint beam toward the scene centre. The default framing clipped the reference lamp at this viewport, so this capture uses the existing orbit zoom. `reproduce-surface.png` shows the blue silhouette outside the selected sphere's amber band, with both surface controls highlighted.

Headed browsers, screen reader speech, webcam and hardware GPU visuals and performance remain unverified. Codex implemented and tested T8c.

## T8b

The studio uses direction E tokens and bundles Lexend and Atkinson Hyperlegible Next from the installed OFL packages. The 3D scene holds the selection label, camera reset and challenge glass bar. Light and Surface controls share the right column and stack below the scene at narrow widths. Progress opens the tutor details, and the first-visit Guide can be dismissed and reopened. Guide includes the keyboard shortcuts, and Explore retains the sweep.

The lighting plot projects the scene onto the X/Z plane with Front at the bottom. A tap, drag or key adjusts the same azimuth as the renderer. Height and Brightness use native vertical ranges with step buttons. Reference preview locks light and surface edits while keeping selection and camera reset available. The renderer changes are limited to set, object, lamp and fill values. The shadow target retains its existing mint colour in `createGroundTarget.ts`, which is outside the ticket's allowed renderer files.

| Command | Observed result |
| --- | --- |
| `moon run app:check` | All seven tasks passed. Vitest passed 226/226 across 25 files. Lint, format, typecheck and production build passed. |
| `moon run app:e2e` | 11/11 Chromium journeys passed, including the Guide and Progress journey, reference locks, keyboard focus recovery and the blocked off-origin reload. The offline test observed requests for both bundled fonts on reload and zero off-origin requests or console/page errors. |
| Pinned Node 26.14.0 with Playwright Chromium and SwiftShader | Captured the scene and layout screenshots. At 1440 CSS px, 320 CSS px and actual 200% tab zoom with an effective width of 320 CSS px, the document width matched the viewport. The 17 tab stops after the mode group in the 320 px Challenge view showed a solid 2 px focus outline. Zero console or page errors were collected. |
| `git diff --check` | Passed. |

The screenshots are under `app/e2e/test-results/t8b/`. `studio-1440.png` shows the selected sphere, lower-right plot lamp and the Challenge feedback inside the scene frame. `studio-320.png` and `studio-200-percent.png` show the controls stacked with the plot and both faders side by side. `guide.png`, `progress.png` and `progress-actions.png` show the Guide and the tutor disclosure. The matched 1038 × 740 canvas captures `scene-before.png` and `scene-after.png` show the floor changing from cool grey to a darker warm pool, with the ground shadow and object silhouettes still visible. The selected-sphere captures show faceting in Flat, an angular highlight in Gouraud, a rounder highlight in Phong and a smaller highlight in PBR.

Contrast ratios use relative luminance and alpha compositing against the named background. The glass measurement uses the set colour behind the glass.

| Pair | Ratio |
| --- | ---: |
| Text on page / set | 15.86:1 / 14.71:1 |
| Secondary text on page / glass | 9.42:1 / 9.34:1 |
| Muted text on page / glass | 5.53:1 / 5.49:1 |
| Sun / cue on page | 11.39:1 / 9.48:1 |
| Plot ring on page | 4.34:1 |
| Hairline / control outlines on page | 1.33:1 / 1.52–2.03:1 |

`moon run app:dev -- --port 4192` and one shell invocation that appended `moon run app:check` after formatting returned `app::missing_home_dir` and “Unable to determine your home directory.” The baseline used pinned Node and Vite directly, and the plain Moon commands passed. A WMI process lookup returned access denied during preview cleanup. That preview was stopped using the PID reported by Vite. Hardware GPU, real touch and pen, webcam, headed and other browsers, and screen reader speech remain unverified. Codex implemented and tested T8b.

## T8a

The challenge panel offers help after three failed checks in the active challenge or three resets within 60 s, or after 45 s of inactivity while unsolved. A pass suppresses idle help through later edits and checks until the learner starts or resets a challenge. Each help action dismisses the offer and starts a 120 s cooldown. The exact correction uses the current scene and tolerance and leaves the attempt log, mastery, and hint level intact. Forget me clears the help history and restarts the idle clock if a challenge is active.

### Accessibility

- Help is inline and polite. The reason and requested correction have separate live regions, and the buttons sit outside the announced text. An offer leaves focus where it is. Activating an action returns focus to Check when its button disappears.
- The visual studio summary stays available during the sweep with live announcements turned off. The existing debounce settles the summary after edits. Reduced-motion styles disable CSS animation, transitions and smooth scrolling. The sweep starts only on explicit Play.
- Brighter control boundaries distinguish buttons, picker, radio indicators, slider tracks, mastery meters and shortcut keys. Native semantics and keys remain in use. The 2 px focus outline covers all interactive control types, with a system highlight in forced colours.
- The challenge picker can shrink within its grid cell, and action buttons wrap at narrow widths. In Chromium, the controls and tutor stack under the viewport. At a 320 CSS px viewport the page's scroll width was 320 px. At actual 200% Chromium tab zoom, both the viewport and scroll width measured 311 CSS px, and the correction action worked.
- The Chromium accessibility tree contained 38 named controls and meters in the 320 px Challenge view with a selected sphere and an active help offer. Forward Tab visited 24 stops in panel order, all with a computed 2 px solid focus outline. The automated keyboard journey exercises offer appearance, activation and focus return at 320 px. Actual screen reader speech remains unverified.

Ratios use relative luminance from the rendered Chromium colours. The old control border against hover was 2.10:1. [WCAG 2.2 contrast definition](https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio)

| Foreground | Background | Ratio |
| --- | --- | ---: |
| Main text `#f1f4f7` | Page `#14191e` / panel `#1c232a` | 16.02:1 / 14.38:1 |
| Muted text `#b9c3cd` | Panel `#1c232a` | 8.88:1 |
| Control text `#f1f4f7` | Control `#252e37` / hover `#34414b` | 12.48:1 / 9.49:1 |
| Control border `#8997a4` | Panel / control / hover | 5.31:1 / 4.61:1 / 3.51:1 |
| Accent `#9ce6d9` | Control / hover | 9.66:1 / 7.35:1 |
| Focus outline `#ffd280` | Panel / hover | 11.17:1 / 7.38:1 |

### Performance and offline

In development, the viewport readout reports sweep FPS from the renderer's frame timestamps and shows its idle state between on-demand frames. The renderer draws on resize, orbit or a visible scene change. The sweep still schedules continuous frames and publishes its control value at about 10 Hz. The existing DPR cap of 2 and the per-light shadow sizes and update policy remain in use.

| JavaScript bundle | Minified | Gzip |
| --- | ---: | ---: |
| Baseline single chunk | 824.41 kB | 220.66 kB |
| T8a app | 266.66 kB | 83.59 kB |
| T8a three.js core | 190.89 kB | 51.40 kB |
| T8a three.js WebGL and controls | 372.47 kB | 88.39 kB |

The production build emits no chunk-size warning. A fresh Playwright context observed zero off-origin requests on initial load. With every off-origin request blocked, the production preview reloaded, resized the WebGL canvas and returned a Shadow target check result. An internet connection is unnecessary. Reload still needs a local server (production preview or dev).

### Headless Chromium FPS (SwiftShader software rendering)

Measured at a 1280 × 720 CSS px viewport and DPR 1. The paired test alternated baseline and T8a in the same Chromium session. It counted animation frames that issued WebGL draw calls across three 5 s samples per case after a 1 s warm-up. The default canvas PNG matched the baseline byte for byte.

| Scene | Baseline median (samples) | T8a median (samples) |
| --- | ---: | ---: |
| Static | 9.8 FPS (11.2, 9.8, 9.2) | 0 FPS (0, 0, 0) |
| Sweep playing | 9.5 FPS (10.3, 9.4, 9.5) | 10.6 FPS (11.2, 10.6, 10.2) |

Separate, unpaired runs measured sweep medians of 10.4 FPS before and 8.8 FPS after. The measurements confirm that the static scene stops issuing frames. The sweep results vary across runs.

### T480 / Legion FPS (human)

| Device | Static or orbit FPS | Sweep FPS | Notes |
| --- | --- | --- | --- |
| T480 | | | |
| Legion | | | |

### Verification

| Command | Observed result |
| --- | --- |
| `moon run app:build` on baseline commit `50a87d7` | Production build passed with a single 824.41 kB JavaScript chunk and the Vite size warning. |
| `moon run app:check` | All seven tasks completed. Vitest passed 218/218 across 23 files. Lint, format, typecheck and production build passed. |
| `moon run app:e2e` | 10/10 Chromium journeys passed on the production preview, including the forced WebGL fallback. The help and offline journeys recorded zero console or page errors. |
| Pinned Node 26.14.0 running `e2e/test-results/t8a/capture.mjs` from `app/` | Captured the software-rendered screenshots, checked computed colours, focus order and actual browser zoom, and recorded zero console or page errors. |
| Pinned Node 26.14.0 running `e2e/test-results/t8a/measure.mjs` and `measure-paired.mjs` from `app/` | Measured rendered frames on ANGLE SwiftShader and matched the default canvas capture against the baseline. The paired run rebuilt the archived baseline with the installed Vite 8.4.1. |
| Pinned Node 26.14.0 running `e2e/test-results/t8a/verify-dev.mjs` from `app/` | Started Vite directly and observed the readout move from idle to 15 FPS during the sweep, then back to idle after Pause, with zero console or page errors. |

Screenshots are in the ignored `app/e2e/test-results/t8a/` directory. `help-offer.png` shows all four actions for Match the reference light. `panel-320px.png` shows the offer and its wrapping actions inside the panel. The sliders, step buttons and surface labels all fit in the column. `studio-320px.png` shows the canvas, controls and tutor stacked. `requested-correction.png` shows the labelled feedback for the current Shadow target setup. `panel-200-percent.png` captures the panel at actual Chromium zoom.

A redirected `moon run app:check` and `moon run app:dev -- --port 4192` failed with `app::missing_home_dir` and “Unable to determine your home directory.” The plain check and e2e commands ran successfully. The development readout was verified through Vite directly. Hardware-accelerated visuals and FPS, real webcam behaviour and other browsers remain unverified. Codex implemented and tested T8a.

## T7

The first failed check shows a concept hint. The second gives a qualitative adjustment and subsequent failures give the check's exact correction. A pass resets that challenge's ladder. Match the reference light tightens to 5° and 0.08× when both concepts reach 80% mastery. The shadow ring uses its fixed radius. The browser saves mastery under `lumalab.profile.v1`. Forget me clears the saved profile and the tutor's in-memory estimates, hints and attempts.

Reproduce the surface uses the sphere's Flat and Matte reference. Reference preview locks the Light, Light type and Surface controls and explains how to resume editing. Selection and view reset work in preview.

| Command | Observed result |
| --- | --- |
| `moon run app:check` | All 7 tasks passed. Vitest passed 185/185 tests across 21 files. Prettier, ESLint, TypeScript and the production build passed. |
| `moon run app:e2e` | 8/8 Chromium journeys passed on the production preview with zero console or page errors. They cover solving the surface challenge, hint escalation, visible mastery changes, reload persistence and Forget me. |
| `moon run app:e2e` with a temporary capture spec | 9/9 passed. The capture ran in headless Chromium at 1440 × 1000 with ANGLE SwiftShader and zero console or page errors. |

The ignored `app/e2e/test-results/t7-visual/` directory contains four screenshots. `tutor-after-failure.png` shows the surface concept hint and 18% estimates for specular highlights and shading. `tutor-after-pass.png` shows those two bars at 57% with the hint cleared. `surface-current.png` shows the selected smooth, glossy sphere with a concentrated highlight. `surface-reference.png` shows visible facets and a softer highlight. The preview keeps the orange selection outline and shows disabled editing controls with a return-to-Current explanation.

Standalone proto invocations and an optional Moon formatter invocation returned “Unable to determine your home directory.” The required Moon checks and the Playwright capture completed. Vite still reports its existing bundle-size warning. Headed visuals, screen reader speech, webcam and hardware GPU behavior and performance are unverified. Codex implemented and tested T7 and the T6 follow-up.

## T6

Challenge mode offers Shadow target and Match the reference light. Checks give actionable feedback on the current attempt, and editing a light or surface clears the previous result. Shadow target marks the goal with a ground ring. Current and Reference show two light configurations in the same scene while keeping the current control values. Reference preview locks light editing, including shortcuts. Reset view restores the camera, and Reset challenge restores the challenge setup.

Explore starts the sweep on request, pauses at the latest azimuth reported to the controls, and stops when the user edits the light. Buttons and the shortcuts disclosure support global shortcuts when focused. The readouts and accessible value text show whole degrees and two decimal places for intensity.

| Command | Observed result |
| --- | --- |
| `moon run app:check` | All seven tasks passed. Vitest passed 140/140 tests across 14 files. |
| `moon run app:e2e` | 6/6 passed on the production preview. The new journeys completed both challenges using the sliders, compared Current and Reference, tested both resets, and stopped the sweep with a slider while reduced motion was enabled. The journeys captured zero console or page errors. |
| `moon run app:e2e` with a temporary capture spec | 7/7 passed, including the capture spec. The browser identified its WebGL driver as ANGLE SwiftShader. The capture reported zero console or page errors. |

The headless Chromium screenshots are in the ignored `app/e2e/test-results/t6-visual/` directory. `shadow-target.png` shows the ring in front of the sphere, with the starting shadow offset to its left. `match-light-current.png` and `match-light-reference.png` show the light highlight and shadows shift across the scene. Both show the current values of 45°, 45°, and 1.00×, and the Reference view dims the disabled controls and explains how to edit again. Headed visuals, hardware GPU behavior, physical-device performance, and screen reader speech are unverified. Vite still reports the existing JavaScript chunk-size warning.

Codex implemented the challenge definitions, UI, renderer marker and tests. The surface check has domain coverage. Its controls and challenge picker integration follow the T4 merge.

## T4

The Surface controls follow the selected object. Flat, Gouraud and Phong use one Blinn–Phong shader with a model uniform. PBR uses three.js standard shading. Matte and Glossy change the highlight parameters or PBR roughness. Spot, Point and Directional use the same domain orbit. The renderer scales spot and point intensity for inverse-square falloff so all three types deliver equal irradiance at the scene centre.

The greybox screenshot showed dim grey objects, a faint sphere highlight and dark platform shadows. With T4's brighter hemisphere fill and teal, tan and lavender surfaces, the objects and highlights are easier to distinguish. At the default view, the 24 × 16 sphere showed planar patches in Flat, an angular glossy highlight in Gouraud, a round highlight in Phong and a smaller highlight in PBR. Matte softened or removed the concentrated highlight in the Phong and PBR captures. Shadows remained visible on the platform with each light type. Spot showed a defined pool of light, Point lit more of the surrounding floor and Directional lit the platform evenly.

All objects cast ground shadows. Flat, Gouraud and Phong omit shadow receiving. The platform, surrounding ground and PBR objects receive shadows. Spot and Directional use 1024² maps and Point uses six 512² faces.

| Command | Observed result |
| --- | --- |
| `moon run app:check` | All 7 tasks completed. Vitest passed 124/124 tests across 16 files. The production build emitted Vite's chunk-size warning. |
| `moon run app:e2e` | 4/4 Chromium tests passed against the production preview. The new journey exercised all models, finishes and light types, checked native radio keyboard navigation, and reported zero console or page errors. |
| `moon run app:dev` and a Playwright script piped to pinned Node 26.14.0 | Captured the greybox baseline and 14 T4 screenshots. Chromium reported ANGLE/SwiftShader and zero console or page errors. |

Screenshots are local verification artifacts under `app/e2e/test-results/t4/`. The set includes `before.png`, each glossy model and light combination, and matte Phong and PBR with Spot. The screenshots used full headless Chromium on ANGLE/SwiftShader at 1440 × 1000 with zero console or page errors. Hardware-accelerated visuals and GPU performance on the T480 and Legion are unverified. Codex implemented T4 and its tests using three.js 0.187.0.

## T3

Explore has a responsive viewport and control panel, synchronized radio and canvas selection, light sliders and step buttons, a camera-only reset, a debounced live status, and a keyboard shortcuts disclosure. The app shows a preparing state and the renderer's WebGL error messages.

| Command | Observed result |
| --- | --- |
| `moon run app:check` | All 6 tasks passed. Vitest passed 85/85 tests across 7 files, including control commands and values, wraparound and clamps, selection sync, keyboard mapping and cleanup, reset, and the status debounce. |
| `moon run app:e2e` | 3/3 passed in Chromium on the production preview. The Explore journey changed azimuth by slider and shortcut, adjusted intensity by button, and kept all light values on reset. The journey and startup smoke test reported zero console or page errors. The forced WebGL2 fallback smoke test passed. |
| `moon run app:dev` | Vite served the studio on `http://localhost:5173/`. |
| `proto run node -- --input-type=module` (from `app/`, Playwright script via stdin) | Drove keyboard-only and mouse-only passes against the dev server in full headless Chromium using ANGLE/SwiftShader. Observed zero console or page errors after setting an inline empty favicon. |

Keyboard-only input reached all panel controls by Tab. Global shortcuts worked with focus outside the controls, and the native arrows moved the focused radio or slider. The focus screenshot showed a visible 2 px gold outline around the azimuth slider. Mouse-only input selected an object through both the canvas and the list, used all three sliders and their buttons, and opened the shortcuts disclosure. After orbiting, Reset view restored the previous canvas image and kept azimuth 259°, elevation 55°, and intensity 1.55×. The controls sat to the right at a 1920 px desktop width. At actual 200% browser zoom they stacked below the canvas at effective widths of 960 and 320 CSS px, with no horizontal overflow.

Headed-browser input and visuals, screen reader speech, other browsers, physical GPU performance, webcam, and real driver-induced context loss are unverified. Vite still warns that the minified JavaScript chunk exceeds 500 kB. Codex implemented T3 and its tests.

### T3 gate script

1. Start `moon run app:dev` and open LumaLab. Orbit the camera away from its starting view, then hand the studio to a teammate.
2. Ask the teammate to select the cube, change the light direction and intensity, and reset the view. Let them choose how to do each action without coaching.
3. Record whether they complete the sequence unassisted. Check for the cube's label and outline, visible lighting changes, and a restored camera with the teammate's light values preserved.

**Result:** the formal gate is not run because no unfamiliar teammate has tried it yet. Ahsan checked the flow informally on 2026-12-05 and found it working, but described the UI as barebones. A later UI and UX pass is planned.

## T2 verification (Windows, 2026-12-05)

| Command | Observed result |
| --- | --- |
| `git fetch origin` and `git rebase origin/main` | Succeeded and brought in merged T1. |
| `proto run pnpm -- install --offline --frozen-lockfile` (from `app/`) | Passed with pnpm 12.26.0, reusing 239 cached packages. |
| `moon run app:check` (first run) | Lint, format, build and 57 Vitest tests passed. Typecheck flagged the test types for Playwright canvas access and the OrbitControls spy. Those types were corrected. |
| `moon run app:check` (final run) | All 6 tasks passed, including lint, format, typecheck, 57/57 Vitest tests across 6 files, and the production build. |
| `moon run app:e2e` | 2/2 passed in headless Chromium on the production preview. WebGL2 was available and the canvas and heading were present with no console errors. The separate forced-unavailable test showed the readable fallback. |
| `moon run app:dev` | Vite served the studio on `http://localhost:5173/`. |
| `proto run node -- --input-type=module` (from `app/`, Playwright script via stdin) | Used Chromium with `--use-angle=swiftshader --enable-unsafe-swiftshader` at 1280×720. The driver reported ANGLE/SwiftShader and the script observed zero console or page errors. |

Manual inspection of the dev-server screenshots showed the sphere, cube and torus knot, shadows across the disc, and the light marker above and to the right of the objects at the default view. Clicking the cube showed its outline. An upward drag stopped at a shallow, above-ground view and kept the cube selected. In a separate browser page using the same dev renderer and store, dispatching `resetView` after orbiting restored the initial screenshot pixel for pixel. The unit tests also check that the light marker shares the spotlight's calculated world position.

The visual check used software WebGL in headless Chromium. Headed-browser visuals, physical GPU behavior and performance on the T480 and Legion, real driver-induced context loss, and webcam behavior are unverified. Vite reported that the minified JavaScript chunk exceeds its 500 kB warning threshold. Codex implemented T2 using the three.js 0.187.0 APIs and the T1 domain and store.

## T1 verification (Windows, 2026-12-05)

| Command | Observed result |
| --- | --- |
| `git rebase main` | Succeeded. Included the T1 contract clarifications from `f193f1f` and the ticket sequencing update from `3cc1579`. |
| `moon run app:check` (before installation) | Two attempts failed. Moon skipped dependency installation after its offline check, so tools such as `tsc` were unavailable. |
| `proto run pnpm -- install --offline --frozen-lockfile` (from `app/`) | Passed with pnpm 12.26.0. Reused 239 packages from the local cache. |
| `proto run pnpm -- exec prettier --write src/domain src/store` (from `app/`) | The sandboxed invocation could not resolve the proto home directory. The retried invocation succeeded and formatted the T1 sources and tests. |
| `moon run app:check` (after installation) | 47 tests passed. Lint flagged mutable render-local selector caching. |
| `moon run app:check` (after the cache fix) | Passed all 6 tasks, including lint, format, typecheck, 48/48 tests across 5 files, and production build. |
| `git diff --cached --check` | Passed for the staged domain changes. |

T1 verification covered the reducer, geometry, store subscriptions and React selector behavior in Vitest. Playwright, browser visuals, WebGL2/GPU behavior, live webcam and hardware performance were unverified. Codex implemented T1 and its tests.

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

- Hamza's Legion (demo machine) beyond the gesture spike run: studio visuals, FPS and the core journeys.
- Hardware-accelerated WebGL2 / GPU behaviour and webcam.
- Branch protection: not configured (private repo; see the T0 handoff).

## Gate results

- Vertical-slice gate: Ahsan reported "T3 is all good" on 2026-12-06 and closed it in issue #5. No separate unassisted run by an unfamiliar teammate was recorded.
- Gesture gate (Day 2): **failed on reliability.**
  - **T480:** averaged about 15 FPS, below the gate's more than 30 FPS criterion. Ahsan judged it smooth enough. Trial counts were not reported.
  - **Legion (Hamza, issue #5):** 20 of 24 finished trials passed (83%; the bar is 18/20), with 31 accidental engages in 50 engage–move–release cycles. FPS (81.5), drift (0) and jumps (0) met the criteria.
- **G1 decision.** The team approved hardening and a retest on 2026-12-06. The subsequent Legion results and 2026-12-19 decision are recorded under T5b-1.1.

## T5a gesture gate

**Gate run on both machines and failed on reliability.** The results are in the table below, and the team's decision is under Gate results.

The original T480 page loop averaged about 15 FPS with synchronous main-thread inference. T5b-1 added the GPU delegate. The studio has no gesture-enabled FPS measurement.

The spike runs from the dev server with a local MediaPipe model and CPU inference. Its light marker and trial totals live in the page. The production build has no spike entry point or camera integration. The model and WASM are copied as unreferenced static assets by Vite's public-directory handling. Attribution and hashes are in [ATTRIBUTION.md](ATTRIBUTION.md).

| Check | Observed result |
| --- | --- |
| `moon run app:check` | All seven tasks passed, including lint, format, typecheck, 82/82 Vitest tests and the production build. |
| `moon run app:e2e` | 2/2 production Chromium tests passed. |
| `moon run app:dev -- --port 5175` and a separate headless Playwright smoke check | Port 5173 was occupied. On port 5175 Chromium loaded the model and classic WASM from localhost, ran inference with a synthetic camera on two starts, released the stream on stop and copied the plain-text summary. The page's policy blocked the SDK's attempted telemetry connections. No network requests went to a remote host. |
| Production output inspection | `dist/spike/gesture.html` was absent. A search for `getUserMedia`, `HandLandmarker` and the gate title in the studio bundle and HTML returned no matches. |

Real webcam, representative lighting, physical GPU and hardware FPS on the T480 and Legion remain unverified. The page measures its own loop under main-thread inference. The studio renderer runs separately from this spike, so these FPS describe the spike workload.

### Protocol for the T480 and the Legion

1. From the repo root, run `moon run app:dev` and open `http://localhost:5173/spike/gesture.html` in Chromium. If the port is occupied, run `moon run app:dev -- --port 5175` and use that port. Use an anonymised person ID and reload before each person to clear the recorder.
2. In normal lighting, select **Start camera** and allow access. On each machine, run 20 intentional trials per person. Start with an open hand and select **Start trial**. Pinch, move the marker at least 5°, release, then move the open hand for one second to check for drift. Flag any unintended engage during the trial and select **Finish trial** after every attempt, including failures.
3. Select **Copy results**. Record trial passes, drift and jumps, accidental engages, average page FPS and median/p95 inference time. Keep this summary for the normal-light trials before running the separate edge-case checks. The gate requires at least 18/20 passes on both machines, zero drift after release, zero jumps on reacquire and more than 30 FPS on both. Record accidental engages and observations in the table.
4. In separate runs, deny camera permission and check the message. Restore permission, then disable or disconnect the camera and check the no-camera message. Try poor lighting and deliberately move the hand out of frame while pinched. The marker should hold until the person opens the hand and pinches again, with no jump. Start and stop repeatedly and check that the preview clears and the camera indicator turns off each time. Add the observed outcomes to Notes.
5. The team decides whether the results justify T5b or cutting G1.

| Machine | Person | Trials passed/20 | Drift | Jumps | Accidental engages | FPS | Inference ms (median/p95) | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| T480 | Ahsan | not reported | | | | ~15 (average) | | Reported in issue #5 as smooth enough, with nothing else wrong |
| Legion | Hamza | 20 of 24 finished (page counter: 20/20) | 0 | 0 | 31 | 81.5 (average) | 29.1 / 34.7 | 50 cycles, 9,217 inferences. Edge-case notes not supplied. Default thresholds, no calibration |
