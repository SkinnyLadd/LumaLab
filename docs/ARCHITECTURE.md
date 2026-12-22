# LumaLab — Architecture and contracts

Contracts that tickets implement against. Changing a contract needs team approval and an update here in the same PR. Type names are binding; internals are up to the implementing ticket.

## 1. Stack (pinned)

| Tool                                      | Version              | Notes                                                                          |
| ----------------------------------------- | -------------------- | ------------------------------------------------------------------------------ |
| Node                                      | 26.14.0 (Active LTS) | via proto `.prototools`                                                        |
| pnpm                                      | 12.26.0              | `.prototools` + `packageManager` in `package.json`                             |
| moon                                      | 2.6.0                | task runner via proto; `moon run app:<task>` (2.3.x fails with pnpm 12)        |
| TypeScript                                | 6.0.x                | 7.x is excluded: typescript-eslint supports `<6.1`                             |
| React / react-dom                         | 19.x                 | UI panels only                                                                 |
| Vite                                      | 8.x                  | `@vitejs/plugin-react` 6.x                                                     |
| three                                     | 0.187.x              | direct use, no React Three Fiber; `OrbitControls` from `three/examples/jsm`    |
| Vitest                                    | 5.x                  | jsdom environment for UI tests                                                 |
| Playwright                                | 1.65.x               | Chromium smoke/journey tests in `e2e/`                                         |
| ESLint 10 + typescript-eslint, Prettier 3 |                      | lint/format                                                                    |
| `@mediapipe/tasks-vision`                 | 1.3.x                | **only installed by ticket T5a**; model + WASM copied into `public/mediapipe/` |

Exact versions are in `app/package.json` and `app/pnpm-lock.yaml`. No backend. Static build served on localhost (secure context for the camera).

## 2. Repository layout and source tree

```
.prototools  .moon/  .github/      toolchain pins, moon workspace, PR template
AGENTS.md  CLAUDE.md  README.md    agent rulebooks (tools expect them at root), overview
docs/                              context, conventions, architecture, plan, status, proposal/
app/                               the web app (moon project `app`); all code paths in docs are relative to here
  package.json  pnpm-lock.yaml  moon.yml  vite/ts/eslint/prettier/playwright configs
```

Vite builds two HTML entries. Both paths work on the dev server and production preview.

| Route | HTML entry | React entry |
| --- | --- | --- |
| `/` | `index.html` | `src/landing/main.tsx` |
| `/studio/` | `studio/index.html` | `src/main.tsx` |

The pages share React, local fonts and design tokens. The landing page uses a local JPEG captured from the LumaLab scene. Only the studio loads the app composition and the separate three.js core and WebGL chunks.

### Source tree (`app/`)

```
src/
  landing/     landing page, styles and local scene render
  domain/      pure: state types, defaults, commands, reducer, validation, geometry helpers, challenges + checks
  store/       tiny external store (subscribe/getState/dispatch) + React hook via useSyncExternalStore
  graphics/    StudioRenderer + scene, lights, materials, shading/ (GLSL), picking, camera, sweep
  ui/          React components: layout, panels, controls, challenge/tutor panels, status
  input/       keyboard bindings; gesture/ (camera adapter, pinch state machine, one-euro filter, calibration)
  tutor/       pure: learner model (BKT), attempt log, misconception rules, hint ladder, frustration signals, persistence
  app/         composition: creates store, renderer, adapters; wires subscriptions
e2e/           Playwright tests
public/        local static assets (later: mediapipe/)
```

Tests are colocated as `*.test.ts(x)`. Pure modules (`domain`, `tutor`, `input/gesture` logic) have no DOM or three.js imports.

## 3. Conventions

- World: right-handed, **Y up**, units in metres. Ground plane at y = 0. Scene centre at the origin.
- Light position on a sphere of fixed radius `LIGHT_RADIUS = 6` around the origin: `x = r·cos(el)·sin(az)`, `y = r·sin(el)`, `z = r·cos(el)·cos(az)`. Azimuth 0° = +Z (toward the default camera), 90° = +X (to the camera's right). Seen from directly above (looking down −Y, with the camera side at the bottom), this runs counter-clockwise: 0° at the bottom, 90° at the right, 180° at the top and 270° at the left.
- **State and command payloads are always in degrees.** Any function that does trigonometry (domain geometry helpers such as `lightPosition`/`shadowPoint`, or graphics code) converts to radians internally. Radians never appear in state, commands or function signatures.
- Azimuth normalised to [0, 360). Elevation clamped to [10, 80]. Intensity clamped to [0, 2], step 0.05.
- Angular difference: `angleDiff(a, b) = ((((b - a) % 360) + 540) % 360) - 180`. It accepts arbitrary (unnormalised) inputs and always returns a value in [-180, 180), e.g. `angleDiff(720, 0) = 0`, `angleDiff(0, 180) = -180`, `angleDiff(350, 10) = 20`.
- Time: `performance.now()` milliseconds, passed in explicitly to pure functions (no hidden clocks), so tests are deterministic.
- Light sweep: azimuth advances at `SWEEP_DEG_PER_SEC = 30` from `sweep.startAzimuthDeg`; elevation and intensity unchanged.
- Scene layout (pure data, `src/domain/scene.ts`, owned by T1; the renderer builds meshes from it): platform disc radius 4 on y = 0; `sphere` centre (−1.6, 0.6, 0.4), radius 0.6; `cube` centre (0, 0.5, −0.4), edge 1.0; `torusKnot` centre (1.6, 0.7, 0.4), radius 0.45, tube 0.15. Default camera at (0, 4, 9) looking at (0, 0.5, 0).
- Device pixel ratio capped at 2. Shadow map 1024² by default (2048² only if measured fine on the T480).

## 4. State (`src/domain/state.ts`)

```ts
type ObjectId = 'sphere' | 'cube' | 'torusKnot';
type ShadingModel = 'flat' | 'gouraud' | 'phong' | 'pbr';
type Finish = 'matte' | 'glossy';
type LightType = 'spot' | 'point' | 'directional';
type Mode = 'explore' | 'challenge';
type ChallengeId = 'shadowTarget' | 'matchLight' | 'reproduceSurface';
type GestureStatus = 'off' | 'requesting' | 'unavailable' | 'searching' | 'ready' | 'engaged' | 'lost';

interface LightState {
  azimuthDeg: number;
  elevationDeg: number;
  intensity: number;
  type: LightType;
}
interface SurfaceState {
  shading: ShadingModel;
  finish: Finish;
}

interface StudioState {
  mode: Mode;
  challengeId: ChallengeId | null; // non-null iff mode === 'challenge'
  selectedObjectId: ObjectId | null;
  exploreSnapshot: Pick<StudioState, 'light' | 'surfaces' | 'selectedObjectId'> | null;
  light: LightState;
  surfaces: Record<ObjectId, SurfaceState>;
  referencePreview: boolean; // show the challenge reference instead of current; never mutates current
  sweep: { playing: boolean; startedAt: number | null; startAzimuthDeg: number };
  viewResetToken: number; // incremented by resetView; renderer resets its camera when it changes
  gesture: GestureStatus; // starts off and resets when the camera stops
  challengeResult: ChallengeResult | null; // last check result
  tutor: TutorState; // mastery, attempts and in-memory help state (see §9)
}
```

Defaults are in `src/domain/defaults.ts`. The studio starts in Explore with the sphere selected, light azimuth 45°, elevation 45°, intensity 1, Spot, and Phong/Glossy on all surfaces. Tutor defaults are defined in §9.

**The renderer owns the 3D view** through OrbitControls. The store holds `viewResetToken`. Reset view never touches light or surfaces. The hand controller owns a separate webcam session.

## 5. Commands (`src/domain/commands.ts`)

Discriminated union; the reducer is `reduce(state, command, now) → state`, pure and total. Invalid values are clamped or normalised, never thrown.

```ts
type Command =
  | { type: 'selectObject'; id: ObjectId | null }
  | { type: 'setLightDirection'; azimuthDeg: number; elevationDeg: number; source: InputSource }
  | { type: 'nudgeLight'; dAzimuthDeg: number; dElevationDeg: number; source: InputSource }
  | { type: 'setIntensity'; intensity: number; source: InputSource }
  | { type: 'setLightType'; lightType: LightType }
  | { type: 'setShading'; id: ObjectId; shading: ShadingModel }
  | { type: 'setFinish'; id: ObjectId; finish: Finish }
  | { type: 'setMode'; mode: Mode; challengeId?: ChallengeId }
  | { type: 'setReferencePreview'; on: boolean }
  | { type: 'playSweep' }
  | { type: 'pauseSweep'; azimuthDeg: number }
  | { type: 'resetView' }
  | { type: 'resetChallenge' }
  | { type: 'checkChallenge' }
  | { type: 'tutorTick' }
  | { type: 'dismissHelp' }
  | { type: 'tutorRevealCorrection' }
  | { type: 'tutorForget' }
  | { type: 'tutorLoad'; mastery: Partial<Record<Concept, number>> }
  | { type: 'setGestureStatus'; status: GestureStatus }; // T5b-2
type InputSource = 'ui' | 'keyboard' | 'gesture' | 'sweep';
```

`setGestureStatus` is dispatched only by the gesture controller (§10). It mirrors the controller's camera and pinch state into the store, which then drives the UI and the light marker. Moving to `'engaged'` also stops the sweep (rule 6). The other values are stored as they are.

### Mode semantics

- `setMode { mode: 'challenge', challengeId }`: sets `mode`/`challengeId`, applies that challenge's `start` light and surfaces, clears `challengeResult`, sets `referencePreview` false and stops the sweep. Select the sphere on entry and on restart. Capture the Explore light, surfaces and selection only on the transition out of Explore. Without `challengeId` it is a no-op.
- `setMode { mode: 'explore' }`: `challengeId` null, `referencePreview` false, `challengeResult` null. Restore and clear the in-memory Explore snapshot if present. Animation stays stopped.
- `setReferencePreview { on: true }` is ignored unless the active challenge has a `reference`. The UI hides the setting values, locks light shortcuts and offers Back to Current in place of Check during preview. Object selection and `resetView` remain available.
- `resetChallenge` and `checkChallenge` are no-ops in Explore mode. In Challenge mode, checking uses `toleranceFor` with the current mastery, stores the result, then records the attempt and updates the tutor.
- `tutorLoad` applies valid concept mastery values to the tutor. `tutorForget` restores the tutor defaults.
- `tutorTick`, `dismissHelp`, and `tutorRevealCorrection` have an effect only in Challenge mode. The app starts a 5 s tick interval when entering Challenge mode and clears it on exit or unmount. Dismiss sets the cooldown. Reveal checks the current work for feedback without recording an attempt.

### Arbitration rules (reducer-enforced)

1. **Conventional light input** includes `setLightDirection`, `nudgeLight` and `setIntensity` from the UI or keyboard, plus `setLightType`. It stops the sweep and releases a grip. The studio routes conventional commands through the controller before reducing them. This also cancels an unfinished pinch when a fader is already at its limit and no store notification would fire.
2. The reducer ignores gesture light commands unless engaged and outside reference preview. Opening Guide, Tutor or Reference suspends pinching. All task entry paths including recommendations use gesture-aware dispatch. Returning to the current view, changing modes or challenges, and restarting a challenge require fresh arming.
3. `setReferencePreview` never changes `light` or `surfaces`. Challenge checks always use the current state, never the reference.
4. `resetChallenge` restores that challenge's documented start state (light + surfaces) and clears `challengeResult`; it does not touch the camera. `resetView` only increments `viewResetToken`.
5. With `prefers-reduced-motion`, `playSweep` is still allowed when explicitly pressed, but never autoplays.
6. Engaging stops the sweep. Pressing Play cancels a grip before starting the sweep. While engaged, the renderer enlarges the lamp marker and redraws even if the light position has yet to change.
7. Light commands with `source: 'sweep'` are ignored while the sweep is stopped. A late tick cannot overwrite a paused azimuth, a manual edit, or a challenge's start state.
8. A change to any light or surface value in Challenge mode clears `challengeResult`. Preview toggles, object selection and `resetView` keep the result because they leave the attempt intact.

## 6. Store (`src/store/`)

`createStore(initial, reduce, clock) → { getState, dispatch, subscribe }`. React reads via `useStudio(selector)` (built on `useSyncExternalStore`). The renderer subscribes directly; React is not in the render path. No other global state.

## 7. Renderer (`src/graphics/StudioRenderer.ts`)

```ts
class StudioRenderer {
  constructor(
    canvas: HTMLCanvasElement,
    opts: {
      getCurrentState?(): StudioState;
      onPick(id: ObjectId | null): void;
      onSweepTick(azimuthDeg: number): void;
      onError(e: RendererError): void;
    },
  );
  update(state: StudioState): void; // diff-apply; idempotent
  dispose(): void; // geometries, materials, textures, renderer, listeners, rAF, ResizeObserver
}
```

- Owns the `WebGLRenderer`, scene, camera, OrbitControls (bounded polar angle so the camera can't go below ground; distance limits), lights, light marker, selection outline, ground target marker.
- **One rAF loop.** During the sweep, the loop computes the displayed azimuth from `sweep.startedAt` and the time, and calls `onSweepTick` at about 10 Hz. The app dispatches `setLightDirection` with `source: 'sweep'`.
- Picking: raycast on pointer click (not drag: ignore if the pointer moved more than 4 px) → `onPick`. The renderer never dispatches commands itself.
- WebGL2 unavailable or context lost → `onError`. The UI shows a readable error state.
- Resize via `ResizeObserver`; DPR capped.
- Reference preview uses the same scene objects. The app passes `displayedState(state)` to `update` and supplies the store's `getState` as `getCurrentState`. During `update`, drawing uses the display snapshot and `cueFor` uses the original snapshot. Usage without `getCurrentState` treats the drawing snapshot as current state too.
- The renderer owns the cue geometry and materials. A cue change or lamp movement requests a frame through the existing on-demand loop. The static halo needs no animation frames, and scene disposal releases the cue resources along with the rest of the scene.

### Shading (`src/graphics/shading/`)

- The custom `ShaderMaterial` selects the model via `uShadingModel`. Flat shading uses the cross product of the view-position derivatives as the face normal. Gouraud evaluates Blinn–Phong at vertices and interpolates the lit colours. Phong interpolates the normals and evaluates Blinn–Phong per fragment. The models share a 24 × 16 segment sphere. This keeps the outline reasonably round while exposing Gouraud's limited sampling of glossy highlights at the default view.
- The shader evaluates lighting in view space using linear colours. It shares the scene's light position, ray direction, colour, intensity and spot cone with penumbra, plus its hemisphere fill. `uShininess` and `uSpecular` control highlight width and strength. Three's tone-mapping and colour-space chunks handle output.
- Spot and point lights apply inverse-square falloff. Their intensity is scaled by the square of the orbit radius to match the directional light's irradiance at the scene centre for the same slider value. The directional light aims from the orbit position toward the origin. Spot and directional markers point along the rays and the point marker shows the source.
- `pbr` uses `MeshStandardMaterial` (matte: roughness 0.9; glossy: roughness 0.2).
- All objects cast shadows using three's generated depth material for spot and directional lights and its distance material for point lights. The standard-material ground and PBR objects receive shadows. The custom materials omit shadow receiving. The scene uses a 1024² spot or directional map and a 512² map per point-light cubemap face.
- Comments must explain each model's maths so that students can defend it.

## 8. Challenges (`src/domain/challenges.ts`)

`CHALLENGE_SETUPS` supplies the start states and references. `CHALLENGES` extends those setups with titles, instructions, and checks. The app passes `displayedState(state)` to `renderer.update`. The helper returns the original snapshot when preview is off or unavailable. When preview is on, it returns a drawing snapshot with the reference light and/or reference surfaces applied, leaving the store snapshot untouched.

```ts
interface ChallengeSetup {
  // T1
  id: ChallengeId;
  concepts: Concept[];
  start: { light: LightState; surfaces: Record<ObjectId, SurfaceState> };
  reference?: { light?: LightState; surfaces?: Partial<Record<ObjectId, SurfaceState>> };
  target?: { x: number; z: number; radius: number }; // ground disc, shadowTarget only
}
interface ChallengeDef extends ChallengeSetup {
  // T6
  title: string;
  instructions: string;
  check(state: StudioState, tolerance: Tolerance): ChallengeResult;
}
interface ChallengeResult {
  passed: boolean;
  metrics: Record<string, number>;
  feedback: string;
}
type Concept = 'direction' | 'intensity' | 'specular' | 'shading';
interface Tolerance {
  angleDeg: number;
  intensity: number;
  groundRadius: number;
}
```

Setup data (all `start` values = defaults from §4 unless stated):

- `shadowTarget` — concepts `[direction]`; no reference; `target` = `shadowPoint` of the solution light {az 200°, el 40°, spot} through the sphere centre, radius 0.35 (computed in code, not hard-coded).
- `matchLight` — concepts `[direction, intensity]`; reference light {az 300°, el 30°, intensity 1.4, spot}.
- `reproduceSurface` — concepts `[specular, shading]`; reference surfaces `{ sphere: { shading: 'flat', finish: 'matte' } }`.

Checks (T6):

- `shadowTarget`: hit = intersection of the ray from the light position through the sphere centre with y = 0 (directional light: along the light direction). Pass if `|hit − target| ≤ target.radius`. The pure helper `shadowPoint(light, objectCentre)` lives in `src/domain/geometry.ts`.
- `matchLight`: pass if `|angleDiff(az)| ≤ tol.angleDeg`, `|Δel| ≤ tol.angleDeg` and `|Δintensity| ≤ tol.intensity`.
- `reproduceSurface`: exact match on shading + finish for the named object.
- `DEFAULT_TOLERANCE` sets angle to 10°, intensity to 0.15, and `groundRadius` to the target radius of 0.35 m. The shadow check uses the marked ring's radius. The tutor (T7) may tighten the light tolerances to 5° / 0.08 at high mastery.
- A result describes the current attempt at the time of the check. Light or surface edits and challenge resets clear it.

## 9. Tutor (`src/tutor/`, T7)

The tutor is pure logic in `src/tutor/`, and its state is a slice of `StudioState`, so the store remains the only global state. The reducer calls the tutor's pure functions. All tutor maths is unit-tested without React or three.js.

```ts
interface TutorState {
  mastery: Record<Concept, number>; // P(mastered), BKT
  hintLevel: Record<ChallengeId, 0 | 1 | 2>; // next failed check
  log: Attempt[]; // last 20 checks, in memory only
  misconception: { id: string; explanation: string } | null; // from the latest check
  resets: number[]; // newest 10 reset timestamps, oldest first
  lastActivityAt: number | null; // current challenge's idle clock
  helpOffer: { reason: 'failedChecks' | 'resets' | 'idle'; at: number } | null;
  helpCooldownUntil: number;
  solved: boolean; // pass recorded since starting or resetting the active challenge
  revealedCorrection: { challengeId: ChallengeId; text: string } | null;
  cueBoundary: { attempt: Attempt | undefined; helpOffer: TutorState['helpOffer'] } | null;
}
interface Attempt {
  challengeId: ChallengeId;
  at: number;
  light: LightState;
  surfaces: Record<ObjectId, SurfaceState>;
  result: ChallengeResult;
  hintLevel: 0 | 1 | 2; // level shown for this attempt
}
```

- **Mastery (I1).** The tutor starts every concept at 0.2 with hint levels at 0, an empty log and no misconception. BKT uses `{ pInit 0.2, pLearn 0.15, pSlip 0.1, pGuess 0.2 }` per concept. Each check updates every concept of the active challenge, treating `correct` as `result.passed`. The posterior accounts for the observed result, then the learning transition adds a chance to learn from the attempt.
- **Adaptive tolerance (I1).** When every concept of the active challenge has mastery ≥ 0.8, its light tolerances tighten from 10° / 0.15 to 5° / 0.08. `groundRadius` stays at the visible ring radius. `checkChallenge` uses `toleranceFor(tutor, challengeId)` before updating mastery. Match the reference light records which values were in range for that check in `result.metrics`. The Tutor shows the next check's limits and explains any mastery-driven tightening. The Check button uses those limits as its accessible description.
- **Hint ladder (I1).** `hintLevel[challengeId]` is the level that the *next* failed check will show. On a failed check, the reducer records that level on the attempt (`Attempt.hintLevel`), then raises the stored level by 1, up to a maximum of 2. A pass resets it to 0. The panel shows the hint for the latest attempt at the level recorded on it, built from `result.metrics`, so the first failure shows level 0 and the second shows level 1. Level 0 gives the concept, for example "Shadows fall on the side opposite the light." Level 1 gives a qualitative direction, such as "Move the light further around to the left" or "Lower the light". Level 2 directs attention to the in-scene cue. Show answer reveals the exact correction on request.
- **Contextual teaching cues (T8c).** `cueFor(state)` selects guidance in an unsolved Challenge run when its latest check failed at recorded `hintLevel ≥ 1` or a new help offer is showing. A pass, Explore, and reference preview hide it. Returning to Current restores an eligible cue. `setMode` and `resetChallenge` mark any prior qualifying attempt and offer as the cue boundary, so the next cue needs a fresh qualifying check or offer. A new offer can use metrics from the last failed check for that challenge. Light and surface edits keep the cue and its control choices. The live ray follows the lamp. When an offer is the sole trigger, dismissing it hides the cue.
  - Shadow target draws a dashed Cue ray through the sphere centre to the checked shadow point, with a dot and a static soft halo around the Sun target ring. For a directional lamp, the ray through the sphere stays parallel to the lamp-to-origin direction. The larger absolute angular error picks direction or height. A tie or absent metrics picks direction.
  - Match the reference light shows a translucent lamp at the reference position and a faint dashed beam toward the scene centre. Its controls come from the recorded tolerance flags, with direction, height and brightness all cued before the first check. Reproduce the surface outlines the sphere and cues its mismatched shading or finish, with both cued before the first check.
  - The relevant panel and controls show a Cue outline and a short visible label. The studio's polite live region updates the cue text when it appears or changes. Light readout updates leave the cue announcement text intact. The renderer receives both snapshots as described in §7.
- **Misconceptions (I2).** Rules have the form `(log, challengeId) → { id, explanation } | null`. They are pure and evaluated after each check. The latest match is shown with its explanation. At least these three rules are required:
  1. `light-toward-shadow` (shadowTarget): across the last two failed attempts, the light's ground projection moved closer to the target while the shadow moved further from it.
  2. `intensity-for-direction` (matchLight): intensity changed between the last two failed attempts while intensity was already within tolerance and direction was not.
  3. `shading-for-highlight` (reproduceSurface): two or more consecutive failed attempts changed the sphere's shading model while its finish stayed wrong. The explanation: highlight strength comes from finish, and shading changes how lighting is interpolated.
- **Recommendation (I1).** Pick the challenge whose concepts have the lowest mean mastery, excluding the active challenge when another remains. Ties use picker order. The reason names the concepts and their mean mastery.
- **Commands.** The reducer updates `tutor` inside `checkChallenge` by recording the attempt and updating mastery, the hint level and the misconception. `tutorForget` resets the slice to defaults. `tutorLoad { mastery }` applies a saved profile at start-up. Values that are not finite numbers in [0, 1] are ignored.
- **Persistence.** The app loads `{ version: 1, mastery }` from `localStorage` key `lumalab.profile.v1` on start-up with `tutorLoad` and saves the four mastery values after changes. A corrupt profile leaves the initial estimates in place. An unavailable browser store still allows the tutor to learn during the session. "Reset tutor progress" dispatches `tutorForget` and removes the key. Attempts and hints live in memory.
- **Panel UI.** Mastery is shown per concept as text and a bar, with the hint, any misconception explanation, the recommendation with its reason, and "Reset tutor progress". Each item says why it appeared.
- **Frustration (I3, T8a).** Help uses behaviour signals. The reducer evaluates the command's `now` in Challenge mode while no offer is showing and `now ≥ helpCooldownUntil`. Three failed checks in the active challenge or three challenge resets within an inclusive 60 s window trigger an offer. When more than one reason applies, failed checks take priority, followed by resets and then idle time.
  - A user command in Challenge mode updates `lastActivityAt`. Sweep updates, profile loading, ticks and hand status transitions do not count as activity. A gesture counts when it changes the light. A `tutorTick` offers idle help after 45 s without activity while the active challenge is unsolved. A pass keeps the challenge solved through later edits and checks. Starting or resetting a challenge clears `solved`. `tutorForget` restores the tutor defaults and starts a fresh idle interval when a challenge is active.
  - The offer gives its reason and lets the learner show the reference when available, try the recommendation, reveal the exact correction, or dismiss help. Every action sends `dismissHelp`, which clears the offer and sets a 120 s cooldown. Starting a challenge or leaving Challenge mode clears the current offer and preserves the cooldown.
  - `tutorRevealCorrection` runs the active challenge's check against the current scene with `toleranceFor` and stores the feedback. It works before the first attempt and preserves the attempt log, mastery and hint levels. The challenge panel replaces the hint with the requested answer. A light or surface change, mode change, reset, check or `tutorForget` clears it.

## 10. Gesture (`src/input/gesture/`, T5)

The studio offers hand control below both settings tabs in Explore and Challenges. The disclosure explains privacy before Enable camera. Collapsing it keeps the status and stop action available. It starts off for every visit. The development page at `/spike/gesture.html` owns its own camera and marker for controlled trials. Both paths use the same adapter, calibration, grip state machine and movement mapping.

- `CameraAdapter`: start/stop `getUserMedia`, owns the `HandLandmarker` (VIDEO mode, `numHands: 1`), runs `detectForVideo` on the main thread throttled to ≤30 Hz with one detection in flight. Emits `{landmarks, t} | {none, t}`. Stops all tracks on disable/dispose. A worker is only considered if measured FPS suffers.
  - **Confidence (T5b-1):** the detection, presence and tracking confidences are set to 0.7. A result whose handedness score is below 0.7 is emitted as `{none, t}`.
  - **Delegate (T5b-1):** it tries `'GPU'` first and falls back to `'CPU'` if model creation fails. It reports which delegate ran.
  - **Quality (T5b-1):** it reports tracking quality as the share of the last 2 s of frames that contained a hand. Below 60%, the UI advises a plain background and front lighting.
- `PinchMachine` reports `searching | ready | engaged | lost`, arming and pending pinch flags, and a relative motion delta. The adapter supplies camera status. In T5b-1.1 the thumb and index tips determine the grip, while the mean of the wrist and four knuckle bases (landmarks 0, 5, 9, 13 and 17) controls motion. This keeps the fingers free to open without steering the marker.
  - **Measurement.** Divide the projected thumb–index distance by the wrist–middle knuckle distance after correcting for image aspect ratio. Missing or nonfinite required coordinates and palm spans under 5% of image width count as hand loss.
  - **Arming.** Require three or more consecutive fresh frames above the release threshold spanning at least 150 ms. Once armed, passing through the band between thresholds is allowed. Require three or more fresh frames strictly below the engage threshold spanning at least 160 ms to engage. An interruption restarts the pending hold. Seed both filters on the completing frame and emit zero initial movement.
  - **Release and recovery.** The first frame above release freezes motion and starts open-hand confirmation. Loss, `cancel()` or a gap over 150 ms clears both holds and the movement baseline. Require a fresh open hand after each. Reject duplicate, backward, future and over-150-ms-old samples.
- **Command poses (T5c).** `classifyCommandPose()` is a pure landmark classifier. It corrects vertical distances for video aspect ratio, normalises distances by palm size and combines finger joint angles with wrist-to-tip reach. It reports open palm, pointing, thumbs up, V sign, three raised fingers, fist, rock or shaka. Pinch uses a separate distance threshold.
- **Command timing (T5c).** `GestureCommandRecognizer` is a separate one-shot state machine. An open palm arms after at least three fresh frames spanning 300 ms. Each command fires after at least five fresh frames spanning 500 ms. A frame gap over 150 ms, tracking loss, calibration or a paused controller resets it. Each command disarms the recognizer and starts a one-second cooldown; another open palm is required before the next command.
- **Command mapping (T5c).** Pointing cycles `sphere → cube → torusKnot`; thumbs up cycles `spot → point → directional`; V sign cycles the selected object's `flat → gouraud → phong → pbr`; three fingers toggles its `matte/glossy` finish. If no object is selected, surface commands explain that selection is required. Command poses cancel and suppress pinch immediately. Guide, Gesture information, Tutor, reference preview and calibration accept no commands. The information dialog ignores incoming frames and preserves completed calibration steps. The panel shows the rearm instruction, pending hold and completed result; all conventional controls remain available.
- **View commands (T5c).** After the fist hold, the controller translates palm displacement into bounded orbit deltas until release or tracking loss. Rock and shaka produce single reciprocal zoom steps. App forwards these commands to the renderer, which owns OrbitControls and its limits.
- **Studio calibration (T5c).** Show open palm, pinch, pointing, thumbs up, V sign, three fingers, fist, rock and shaka in that order. Each step needs at least eight consecutive recognized frames spanning 800 ms. A wrong pose, missing hand or frame gap over 150 ms restarts only the current step. Open and pinch samples set personalized thresholds; the other steps verify the fixed command classifier rather than training another model. An incomplete step remains active until recognized or cancelled.
- **Threshold calculation.** Require eight or more usable open and pinch observations per pose spanning at least 500 ms. Use the sorted ratios at rounded indices `(n − 1) × 0.1` and `(n − 1) × 0.9`. Reject a central spread over 0.24 in either pose. Let `p` be the high pinch ratio and `g` the gap to the low open ratio. Require `g ≥ 0.24`.
  - Engage at `min(0.40, p + g / 5)` and release at `min(0.65, max(p + g / 2, engage + 0.08))`. Both thresholds must fit strictly inside the gap with at least 0.08 between them. These values are candidates for the hardware retest.
  - The spike uses defaults on rejection. The studio waits for the learner to finish calibration or choose defaults (0.25, 0.40). Recalibration releases the lamp. The current step shows its instruction and restarts its countdown after an interruption. Calibration samples are temporary and thresholds expire with the session.
- **Development trials only.** Measure the peak displacement from engagement using wrapped azimuth and clamped elevation. A clean release after at least 5° of movement can pass. The combined accidental count includes flagged first grabs, extra grabs within a trial and grabs between trials. Record the number of finished trials and any active attempt separately.
- **Studio controller** (`gestureController.ts`)
  - **Session.** The controller connects to a muted, mirrored preview. It loads the camera adapter and its MediaPipe dependency on explicit enable. The studio restricts connections to its own origin. The model and WASM are served locally. Frames and raw landmarks are transient and never sent to the store, network or browser storage.
  - **Sampling.** Video frame callbacks trigger sampling. Only the renderer draws animation frames. A separate timeout expires stale tracking even if the video stops delivering callbacks. The controller checks session identity after asynchronous work and ignores late events.
  - **Feedback.** The store receives status transitions. Arming prompts, countdown, quality, practice and recovery guidance stay in the panel's session view. The panel updates quality at most four times per second. The practice tip can be skipped or completed by moving the lamp at least 2° and releasing it.
  - **Recovery.** Within a rolling 60 seconds, either three distinct tracking losses or three grabs lasting under 300 ms with peak displacement under 2° prompt a dismissible suggestion to use conventional controls. Use the wrapped difference in azimuth and actual clamped elevation to measure peak movement. A system cancellation does not count as a brief grab.
  - **Cleanup.** Disable, hidden page, page exit, unmount and failure stop tracks and sampling, detach listeners, clear timers and release the model. Returning to the page requires explicit enable. A denied camera or missing video callback support leaves conventional controls available.
- `OneEuroFilter` smooths each palm axis independently. The cutoff rises with speed to reduce lag during deliberate motion.
- `mapGesture()` maps mirrored horizontal movement to azimuth and upward movement to elevation. The studio dispatches nonzero deltas through the reducer. The spike applies the `nudgeLight` deltas to its local marker at the adapter’s sampling rate.
- All transition logic is tested with synthetic landmark sequences.

## 11. Testing seams

- Pure modules: Vitest unit tests (reducer invariants, arbitration, wraparound, clamps, shadow geometry, challenge checks, BKT, misconceptions, pinch machine, filter).
- UI: Vitest + jsdom for components with a mocked store; the renderer is mocked at the `StudioRenderer` boundary.
- E2E: Playwright Chromium for key journeys (load, select, change light by slider/keyboard, complete a challenge, reset). WebGL runs in headless Chromium via software rendering; visual correctness is still checked manually.
- Manual only (record results in STATUS): real visuals, real webcam, FPS on the T480 and the Legion, offline launch from a fresh browser session.

## 12. Visual design (direction E)

Approved on 2026-12-05 from the design canvas (https://claude.ai/artifact/ENF79UbBc3NfRL3uk4Rsfw, row "Direction E"). The studio and the landing page share one token file, `src/styles/tokens.css`.

- **Colour.** The page is `#16181b`. Text is `#f2f2ef`, secondary text `#b9bdc2` and muted text `#8b9097` (≥ 5:1 on the page). Hairlines are `rgba(255,255,255,0.10)` and control outlines `rgba(255,255,255,0.14–0.22)`. **Sun** `#ffc56b` is the only accent and is used for light, the lamp and brightness. **Cue** `#7cc4ff` is used only for teaching cues. The scene objects are teal `#5fa8a3`, tan `#c9a27a` and lavender `#a990b8`. The 3D set is dark, with a warm pool of light on the floor.
- **Type.** Fonts are self-hosted through `@fontsource-variable/lexend` and `@fontsource-variable/atkinson-hyperlegible-next` (OFL), so they make no network requests. Lexend at weight 500 with tight tracking (−0.03 to −0.05em) is used for headings, buttons, labels and readouts. Atkinson Hyperlegible Next is used for body copy and hints. Body text is 18 px, and nothing in the studio is under 15 px. Big headings use two lines, with the second line in muted grey and ending in a full stop. Text is sentence case, with no all-caps labels.
- **Shape.** Panels have a hairline border and a 30 px radius, with no fills or shadows. Buttons are pills: the primary is filled `#f2f2ef` with dark text, the secondary is outlined. Choice groups are segmented pills, where the selected segment is filled.
### Workspace revision approved 2026-12-20

- **Lighting plot.** The bottom of the dial is the camera side. At the default view 0° is at the bottom and 90° is on the right. The renderer reports yaw changes through the OrbitControls change listener. Camera yaw rotates the whole diagram, including object centres, without changing the light. A pointer angle measured from screen down is converted back to world direction by adding yaw and wrapping. The readout, keyboard steps, grading and hand deltas remain in world coordinates. At the pole keep the last stable yaw.
- **Input.** Click, tap or drag the dial. Right and Up add 5°, Left and Down subtract 5°, Page Up and Page Down adjust by 15°, Home and End choose 0° and 359°. Focused radio groups, tabs, lists and sliders retain their own navigation. Dragging the scene orbits. Reset view only restores the camera.
- **Workspace.** The desktop grid keeps the scene, selection and task in the viewport. Light and Surface use a scrollable tab panel with a separate hand control row. An Explore pick opens Surface. The surface challenge starts there too. An empty selection disables surface choices. Narrow views use a compact object picker, with document reflow at very short heights.
- **Feedback.** Current offers Check, Restart challenge and a polite result. After a pass, Next challenge follows picker order and the last task offers Back to Explore. The separate Tutor recommendation follows mastery. Reference uses the display projection only. The settings and prior result are hidden until Current returns.
- **Tutor and Guide.** Show four estimated mastery meters, a recommendation and expandable supporting information. Confirm Reset tutor progress before clearing history and the saved profile. The first-visit Guide describes the three main actions and can be reopened. Escape closes the active disclosure before selection shortcuts. Guide dismissal uses the separate `lumalab.onboarding.v1` storage key.
- **Landing.** A single link opens the studio. The static image is a Chromium capture of the project's own WebGL scene at 45° Direction, 45° Height and 1.20× Brightness. There is no scroll animation or tracking code on this page. Source remains in the footer and the studio wordmark returns home.

