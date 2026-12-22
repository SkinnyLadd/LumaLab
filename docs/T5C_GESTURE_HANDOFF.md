# T5c gesture vocabulary — implementation and test handoff

Status: implemented on `feat/t5c-gesture-vocabulary`; manual camera approval is pending. PR #21 contains the first five commits. Seven later commits, including this handoff, remain local until Hamza finishes testing.

## Approved scope

Ahsan approved T5c as a final post-freeze exception. The work extends the optional studio hand control without adding another model, dependency, backend or stored camera data. Conventional controls remain available at all times.

The final gesture mapping is:

| Pose | Function |
| --- | --- |
| Pinch and palm movement | Move the existing light direction and height |
| Open palm | Arm or cancel command recognition |
| Pointing | Cycle sphere → cube → torus knot |
| Thumbs up | Cycle spot → point → directional light |
| V sign | Cycle flat → Gouraud → Phong → PBR shading |
| Three raised fingers | Toggle matte/glossy on the selected object |

A closed fist was implemented first for the finish toggle. Hamza's camera test found that it was not recognized reliably, so commit `33f3d2d` replaced it with three raised fingers. Real-camera confirmation of the replacement is still pending.

## Recognition and safety behavior

- Pose classification uses the existing 21 MediaPipe landmarks. It corrects for video aspect ratio and normalizes measurements by palm size.
- A command needs at least five fresh frames spanning 500 ms.
- Open-palm rearming needs at least three fresh frames spanning 300 ms.
- After a command, recognition has a one-second cooldown and requires another open palm.
- A gap over 150 ms, hand loss, calibration, Guide, Tutor or reference preview resets command recognition.
- A command pose cancels and suppresses pinch immediately, preventing a command hold from moving the light.
- Pending instructions and completed results are visible in the Hand control status.

## Step-by-step calibration

Hamza requested that calibration verify one function at a time instead of using one combined timed window. He approved a recognition-verification wizard rather than a second personalized pose model.

The studio presents nine steps with the workspace update in PR #22.

1. Open palm
2. Pinch
3. Point
4. Thumbs up
5. V sign
6. Three fingers
7. Closed fist for scene rotation
8. Rock sign (index finger and pinky) for zoom in
9. Shaka (thumb and pinky) for zoom out

Each step needs at least eight consecutive recognized frames spanning 800 ms. A wrong pose, missing hand or frame gap restarts only the current step. An incomplete step remains active until it succeeds or the learner cancels calibration.

Open and pinch samples still calculate personalized engage/release thresholds. The other seven steps verify the fixed landmark classifier. Hold each pose still. Scene controls only respond after setup. Calibration data remains in memory for the current camera session only.

## Implementation layout

- `app/src/input/gesture/poseClassifier.ts` — pure static-pose classifier.
- `app/src/input/gesture/gestureCommands.ts` — dwell, rearm and cooldown state machine.
- `app/src/input/gesture/calibrationCapture.ts` — nine-step recognition and threshold sample capture.
- `app/src/input/gesture/gestureController.ts` — camera-frame arbitration, command dispatch and feedback.
- `app/src/ui/GesturePanel.tsx` — setup steps, status and gesture reference.
- `app/e2e/gesture.spec.ts` — production-browser calibration and command journey.

## Commit history

| Commit | Purpose |
| --- | --- |
| `e7b1144` | Add pose classification and temporal command recognition |
| `893543c` | Dispatch object, light, shading and finish commands |
| `a3e49f3` | Explain the gesture vocabulary in Hand control |
| `522a1c5` | Cover commands through the production browser flow |
| `b834e22` | Record initial T5c scope and verification |
| `33f3d2d` | Replace unreliable fist recognition with three fingers |
| `6ee3e77` | Replace the combined calibration window with per-function capture |
| `1042e61` | Add the six-step controller and panel flow |
| `e55b32c` | Exercise all calibration steps in Playwright |
| `ecc56ad` | Align step completion with the eight-sample threshold requirement |
| `f3608d0` | Update architecture, plan, scope and status documentation |

## Final local verification

The final local revision after the calibration work passed:

- ESLint: exit 0.
- Prettier check: exit 0.
- TypeScript: exit 0.
- Vitest: 327/327 tests across 33 files.
- Vite production build: passed; 84 modules transformed.
- Playwright Chromium: 18/18 journeys passed with two workers.

The production gesture journey performs all nine calibration steps, exercises all seven command gestures, verifies the rendered object/light/shading/finish controls, and then rechecks pinch movement, keyboard takeover, reference pause, Tutor flow and camera shutdown.

`moon run app:check` could not start its task graph on this Windows environment because proto's pnpm 12.26.0 installation lacked `bin/pnpm.cjs`. Every constituent check was therefore run directly with the locked app dependencies. The initial five-commit PR revision passed GitHub's `check-and-deploy` workflow; the later local commits have not yet been pushed or checked by GitHub CI.

## Manual evidence and remaining work

Observed manually:

- The original fist finish gesture was not recognized reliably on Hamza's camera.

Not yet verified manually on the final revision:

- Completion of all nine calibration steps with a real hand.
- Three-finger matte/glossy toggling.
- False command frequency and comfort.
- Left/right-handed behavior.
- Legion and T480 performance.

Do not merge PR #21 until the final real-camera flow has been tested. After approval, push the seven local commits, update the PR description if needed, and wait for GitHub CI before review or merge.
