# LumaLab — Project context

Product source of truth. Decisions here were agreed by the team on 2026-12-04/05. Contracts live in `docs/ARCHITECTURE.md`, tickets in `docs/PLAN.md`, real progress in `docs/STATUS.md`.

## 1. Course and team

- Course: CS-337 Human Computer Interaction and Computer Graphics (BSCS, semester 5). Instructor: Dr. Farzana Jabeen.
- Team: Ahsan Adil (dev lead, drives the agents), Hamza Malik, Maheen Munir. Task split is mainly for the presentation and is decided later.
- AI-assisted development and the 3-person team are approved (per team). The proposal brief penalises more than 5% GenAI text, so the team rewrites submitted prose in their own words.
- Source docs (outside the repo, in its parent folder): `COURSE-OUTLINE CS-337.pdf`, `Project List.docx` (items 6 and 26 inspire the gesture angle), `Project Proposal (3).docx` (proposal brief, due 2026-12-05).
- Course alignment: CLO-2 (rendering, animation, 3D, using algorithms and libraries), CLO-3 (effective UI), CLO-4 (iterative improvement). Lab 14 asks for flat, Gouraud and Phong shading, several light types, a PBR comparison, and intensity/colour/shadow study. The proposal brief requires an _intelligent_ (predictive, adaptive or emotional) interface.

## 2. Product

**LumaLab — an adaptive hands-on studio for learning light and materials.** A guided real-time 3D studio in the browser for introductory graphics students and novice digital artists. Learners move a light and change surfaces, see the result immediately, and complete short challenges. An on-device tutor adapts hints and difficulty to them. Learners can also opt in to moving the light with a one-hand pinch in Explore and Challenges.

Problem hypothesis, to be checked with users rather than assumed: novices struggle to connect lighting and shading parameters to what they see.

Core loop: open studio → optional short orientation → change light or surface → observe → compare with reference → check challenge → get adaptive feedback → reset or explore.

HCI question: how do webcam pinch gestures and conventional controls compare for novice light positioning? Measure completion, unintended activations, errors and comfort. Do not assume gestures are better.

## 3. Scope

Rule: a feature ships **complete or not at all**. Nothing half-built, and nothing claimed in the UI or docs that doesn't work.

### Must-have

| ID  | Requirement                                                                                                                                              | Observable acceptance                                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| M1  | One scene: sphere, cube, torus knot on a platform; fixed fill light + main light with visible marker; shadows onto ground                                | Opens offline; renders on T480 (iGPU) and the Legion; no remote assets                                                                           |
| M2  | Light: azimuth (wraps 0–360°), elevation (10–80°), intensity (0–2); type spot / point / directional                                                      | Every control visibly changes the scene; displayed values and marker agree                                                                       |
| M3  | Per-object surface: shading `flat`, `gouraud`, `phong` (team-written GLSL, Blinn–Phong) or `pbr` (three.js standard material); finish `matte` / `glossy` | Selected object is obvious (label + outline, not colour alone); differences are visible and correctly labelled                                   |
| M4  | Bounded orbit/zoom, click-to-select, sliders/buttons/keyboard for everything, reset view                                                                 | Every task possible without dragging and without a camera; visible focus; camera state never lost                                                |
| M5  | Explore mode + 3 challenges (see §4)                                                                                                                     | User can switch modes and complete each challenge with clear result feedback                                                                     |
| M6  | Reference/current toggle; separate reset view and reset challenge                                                                                        | Reference never changes the user's work; reset view keeps light/surface values; reset challenge restores that challenge's documented start state |
| M7  | Light-sweep animation with play/pause                                                                                                                    | Time-based; manual light input stops it; respects `prefers-reduced-motion`                                                                       |
| M8  | Delivery and HCI basics                                                                                                                                  | Loading and WebGL-error states, semantic controls, local build, documented launch, no camera permission needed                                   |

### Intelligence

| ID  | Feature                 | Notes                                                                                                                                                                                                                                                           |
| --- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| I1  | Adaptive tutor          | Simplified Bayesian Knowledge Tracing per concept (`direction`, `intensity`, `specular`, `shading`); hint ladder (general → directional → in-scene cue); tolerance tightens with mastery; recommends next challenge; profile in `localStorage` with "forget me" |
| I2  | Misconception detection | Rules over the attempt log, e.g. light moved toward the desired shadow position; intensity changed to fix a direction error; Gouraud/Phong highlight confusion. Gives a targeted explanation                                                                    |
| I3  | Frustration-aware help  | Behaviour signals only (rapid failed attempts, repeated resets, idle time) → help offer. No facial/emotion recognition                                                                                                                                          |

### Optional hand control

G1: one-hand pinch-and-move light control. Off by default. Pinch (thumb–index distance normalised by palm size, with hysteresis) engages; relative hand motion maps to azimuth/elevation; release holds the light. Re-baselines on each engage. Per-user calibration of the pinch threshold; One Euro filter (Casiez et al., 2012) for speed-adaptive smoothing; suggests sliders after repeated tracking loss or accidental engagements. States: off, requesting, denied/unavailable/error, looking for hand, ready, engaged, tracking lost. On loss: freeze light, end engagement, require a fresh pinch. Any conventional light input ends engagement. MediaPipe Hand Landmarker (pre-trained, not ours), model and WASM bundled locally. Frames and landmarks are never uploaded or stored; tracks stop when disabled.

**Original gate (Day 2)** required 18 successful trials out of 20 on both the T480 and the Legion, with no drift after release, no jump on reacquisition and a frame rate above 30 FPS. The team would also check denial, a missing camera, poor lighting and repeated toggling. The original decision was to cut G1 if it failed this test.

**Gate history.** The first Legion run passed 20 of 24 trials with 31 accidental engagements. On 2026-12-06 the team approved hardening and a retest before integration. The [controlled Legion rerun](https://github.com/SkinnyLadd/LumaLab/issues/16#issuecomment-7871708457) passed 18/20 with zero drift and jumps, but seven accidental engagements exceeded the limit of five. On 2026-12-19 the team [cancelled studio integration](https://github.com/SkinnyLadd/LumaLab/issues/14#issuecomment-7871713412).

**Scope decision (2026-12-20).** After the [pinch reliability fix](https://github.com/SkinnyLadd/LumaLab/pull/17), Ahsan approved optional studio integration as a specific exception to the gate and feature freeze. Real-hand reliability still needs measurement. The prototype remains available for controlled trials. Calibration lasts for the current camera session only, even though the proposal anticipated adaptation across visits.

**Gesture vocabulary decision (2026-12-22).** Ahsan approved [T5c](https://github.com/SkinnyLadd/LumaLab/issues/20) as a final post-freeze scope exception. Pinch-and-move remains the light-positioning gesture. An open palm arms or cancels commands; a pointing pose cycles sphere, cube and torus knot; thumbs up cycles spot, point and directional lights; a V sign cycles flat, Gouraud, Phong and PBR shading on the selected object; and three raised fingers toggle its matte/glossy finish. Conventional controls remain available. The command vocabulary requires deliberate holds and a fresh open palm between commands; it does not add two-hand control or gesture-only navigation.

### Cut order if late

I3 → light types beyond spot → G1 (if unstable) → fewer I2 rules. Never cut: conventional controls, recovery/reset, evaluation, demo readiness.

### Out of scope

Accounts, backend, database, cloud inference, LLM/chatbot, model import, general scene editor, full undo history, physics, two-hand gestures, gesture-only navigation, voice, gaze, custom model training, AR/VR hardware, mobile. No post-processing or UI frameworks just for looks.

## 4. Challenges

1. **Shadow target** — put the sphere's shadow centre inside a marked ground disc. Checked exactly: the ray from the light through the sphere centre meets the ground plane at y = 0; pass if the hit point is within the target radius. Concept: `direction`.
2. **Match the reference light** — match azimuth, elevation and intensity of a reference configuration (shown via the reference toggle). Angular error uses wraparound; tolerances come from tutor difficulty. Concepts: `direction`, `intensity`.
3. **Reproduce the surface** — make a named object show a requested look (e.g. "smooth highlight that follows the light → phong + glossy"). Pass on matching shading + finish; then show a short explanation. Concepts: `specular`, `shading`. A pass means the scene state matches, not proof of understanding; the UI says so.

## 5. Timeline (5 days, agents implement)

| Day | Outcome                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------- |
| 1   | Proposal draft; repo foundation (T0); domain core (T1); renderer greybox (T2)                                 |
| 2   | UI shell + controls → **vertical-slice gate**; gesture spike → **gesture gate**                               |
| 3   | Shading + light types (T4); challenges, reference, sweep (T6); full gesture if gate passed (T5b)              |
| 4   | Tutor I1+I2 (T7); I3, onboarding, accessibility, performance, offline (T8) → **feature freeze at end of day** |
| 5   | 5 peer usability sessions → fixes → quick retest; report, demo rehearsal, backup build; tag `v1.0.0`          |

## 6. Evaluation

- Before/early: 3 short user interviews; peer walkthrough of the vertical slice.
- Day 5: 5 non-team peers, about 15 min each. Tasks: select and change a surface; complete challenge 1; match the reference; recover view/stop the animation; position the light with gesture vs sliders (counterbalanced). Measure unassisted success, time, errors, help requests, 1–7 ease rating and notes. Consent, anonymised, no video recorded.
- Record observation → change → retest. Never fabricate results; don't overclaim from small samples.
- Targets (team-set, not rubric): ≥4/5 unassisted completions per core task; ≥30 FPS on the Legion at 1080p (report T480 numbers as measured); a 20-minute demo with no crash or slowdown; all core tasks with the camera refused.

## 7. Deliverables

Proposal (`docs/proposal/`), working offline build, report (requirements and CLO traceability, design rationale, graphics explanation, evaluation, limitations, attribution of libraries, assets and AI contributions), presentation and backup demo recording. Every team member must be able to explain and defend the code and decisions.
