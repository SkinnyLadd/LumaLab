# How LumaLab works

Suppose you drag the lamp around the sphere. The lighting plot turns your pointer position into an angle. The studio stores that angle, three.js redraws the scene, and the challenge can check the new shadow position. All three use the same coordinates, even after you orbit the camera.

## From input to scene

```mermaid
flowchart LR
    UI[Controls and keyboard] -->|commands| S[Studio store]
    H[Hand controller] -->|commands| S
    H -->|orbit and zoom| R[Renderer]
    S -->|state and command| D[Reducer]
    D -->|next state| S
    D -->|check| T[Challenges and tutor]
    T -->|feedback and estimates| D
    S -->|display state| R
    S -->|values and feedback| UI
    R -->|picks and sweep updates| S
```

[App.tsx](../app/src/app/App.tsx) connects the controls, camera input, store and renderer. React reads the [store](../app/src/store/createStore.ts) through subscriptions. The renderer subscribes directly so it can update a light or a material without rebuilding the scene.

The [reducer](../app/src/domain/reducer.ts) decides which changes take effect. A manual light adjustment stops a sweep and releases a pinch. Late sweep updates cannot undo that edit. Entering Challenges saves the Explore light, surfaces and selection in memory. Returning restores them with the sweep stopped.

The studio keeps a learner’s work separate from the reference. Preview changes the values sent to the renderer. **Check** evaluates the learner’s own settings. Editing a light or surface clears the previous result. Moving the camera leaves it intact.

## Camera and lighting

[StudioRenderer](../app/src/graphics/StudioRenderer.ts) owns the WebGL 2 canvas, camera, lights, materials and picking. OrbitControls limits the viewing distance and keeps the camera above the ground. A click casts a ray from the camera through the pointer into the scene. Dragging orbits instead. Reset view restores the camera without moving the lamp.

The ground is the plane `y = 0`. The lamp moves on a sphere of radius six metres around the origin. [Geometry helpers](../app/src/domain/geometry.ts) convert direction and height from degrees to radians for the calculations. With direction `a` and elevation `e`, the horizontal radius is `6 cos(e)`. Multiplying it by `sin(a)` and `cos(a)` gives the X and Z coordinates. The lamp’s height is `6 sin(e)`.

At the starting view, 0° points towards the camera and 90° points right. When the viewer orbits, the plot rotates with the camera. This keeps a click on the right of the plot aligned with the right side of the scene. The stored direction stays fixed in world coordinates.

The renderer requests frames when the scene changes. During a sweep it advances direction by 30° per second using elapsed time. That keeps the lamp’s speed independent of the frame rate. On disposal it cancels pending frames and releases the scene resources and listeners.

## Why the highlights look different

The [custom shaders](../app/src/graphics/shading/blinnPhong.ts) use the same Blinn–Phong lighting calculation. The difference is where they calculate the normal and evaluate the light.

| Model | Calculation | What to watch for |
| --- | --- | --- |
| Flat | Derive a face normal from neighbouring view positions. | The faces of the sphere become visible. |
| Gouraud | Calculate lighting at each vertex and interpolate the colours. | A narrow highlight can fall between vertices and disappear. |
| Phong | Interpolate normals and calculate lighting at each fragment. | The highlight moves more smoothly across a curved surface. |
| PBR | Use three.js MeshStandardMaterial with roughness 0.9 for matte and 0.2 for glossy. | A rougher surface spreads the reflection over a wider area. |

Point and spot lights follow inverse-square falloff. The studio scales their strength so that comparing them to the directional light at the centre is easier. The point light casts shadows in six directions. The spot and directional lights each use one shadow map. All objects cast shadows. The floor and PBR surfaces receive them. The three custom shaders omit shadow reception.

## How the challenges are graded

The [challenge checks](../app/src/domain/challenges.ts) use scene values. A pass means the scene meets the target. A learner may still need practice explaining why.

- **Shadow target.** Trace a ray from the lamp through the sphere’s centre to the ground. For a directional light, use a parallel ray through the centre. The intersection must lie within 0.35 m of the ring’s centre. This geometric estimate stays consistent across screen resolutions.
- **Match the reference light.** Compare direction, height and brightness. The angular check takes the shortest route around the circle, so 359° and 1° are two degrees apart. Initial tolerances are 10° per angle and 0.15 for brightness. Once both relevant mastery estimates reach 80%, they narrow to 5° and 0.08.
- **Reproduce the surface.** Compare the sphere’s shading model and finish with the reference. Both must match exactly.

## How the tutor adapts

The [learner model](../app/src/tutor/learnerModel.ts) estimates mastery of direction, brightness, specular highlights and shading. Each starts at 20%. A check updates each concept in that challenge with the same pass or fail result. That means a failed light match alone cannot tell the model which of the two concepts caused the difficulty.

The model uses a simplified form of Bayesian knowledge tracing. It assumes a 10% chance of a slip after mastery and a 20% chance of guessing correctly before mastery. After updating the estimate from the result, it assigns a 15% chance of learning to the remaining probability of non-mastery. These probabilities are design choices. The estimates describe performance on the exercises.

The [tutor](../app/src/tutor/) uses the last 20 checks to spot repeated mistakes. For example, moving the lamp towards the ring can send the shadow farther away. The first hint explains the relationship. Later hints suggest a direction and draw attention to the ray in the scene. Revealing the correction leaves the attempt count and mastery estimates unchanged.

The tutor recommends the other challenge with the lowest average mastery across its concepts. It offers help after three failed checks on the active challenge or three resets in a minute, or after 45 seconds of inactivity on an unsolved task. Dismissing help starts a two-minute cooldown.

The browser saves the four estimates locally. **Reset tutor progress** clears them. Attempts and hints stay in memory. If storage is unavailable, the tutor still adapts during the session.

## Hand tracking and its limits

The [hand controller](../app/src/input/gesture/gestureController.ts) loads MediaPipe on request. It tracks one hand using 21 landmarks. Calibration needs eight consecutive recognised frames over at least 0.8 seconds per pose. The palm and pinch samples set personal thresholds. The remaining poses check recognition.

The pinch detector divides fingertip separation by palm length so the ratio changes less as the hand moves towards the camera. The average position of the wrist and four knuckles steers the lamp. Opening the fingers therefore has less effect on its position. A One Euro filter smooths small movements while letting faster motion through.

The [pose recogniser](../app/src/input/gesture/gestureCommands.ts) waits for a stable hold and requires a new open palm after each command. Losing tracking cancels a drag. The gesture list pauses input while preserving completed calibration steps.

In an early prototype, the Legion laptop recorded 31 accidental grabs over 50 cycles. After changes to pinch detection and release, a controlled rerun passed 18 of 20 trials but still recorded seven accidental grabs, above the team’s limit of five. These figures describe the prototype. The team later tested the final gestures on camera. The automated gesture tests use synthetic landmarks and a simulated camera, so they cannot establish a real-world recognition rate.
