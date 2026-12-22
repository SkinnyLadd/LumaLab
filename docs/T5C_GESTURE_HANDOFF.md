# T5c gesture vocabulary — implementation and test handoff

Ahsan confirmed final gesture testing and approved both PRs on 2026-12-23. PR #21 merged at 097fc03. PR #22 adds navigation, live feedback and the gesture list.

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
| Fist and palm movement | Orbit the camera |
| Rock sign | Zoom in |
| Shaka | Zoom out |

A closed fist was implemented first for the finish toggle. Hamza's camera test found that it was not recognized reliably, so commit `33f3d2d` replaced it with three raised fingers. PR #22 uses a fist for orbit with a separate movement threshold.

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

## Presentation rehearsal

1. Start in Explore. Choose the sphere and switch from matte to glossy. Move the light and ask the audience to watch the highlight.
2. Choose Challenges and Shadow target. Check the starting position, read the correction, then move the shadow into the ring. With the original spotlight, direction 200° and elevation 40° center the shadow.
3. Open Gesture information to explain the controls. Closing the list resumes input. Choose Enable camera and Use defaults for a short demo, or calibrate in advance. Show an open palm, point to change objects, then pinch and move the light. Release and stop the camera.
4. If tracking is unstable, use the object list, direction plot and height control. Reset view restores the camera. For a network outage, serve the production build locally as described in the README.

## Verification

Codex reproduced object selection behind the gesture list with synthetic frames, then verified the fix in Chromium. The browser journey also checks that opening the list during calibration preserves the current step. See STATUS.md for commands and results.

Ahsan reported testing the final gestures before the dialog fix. No per-pose accuracy counts, false-command rates, handedness comparisons or laptop performance measurements accompanied that approval. The automated tests use synthetic landmarks and a fake camera.