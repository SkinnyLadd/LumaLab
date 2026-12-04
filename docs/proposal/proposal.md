# LumaLab: An Adaptive Hands-On Studio for Learning Light and Materials

CS-337 Human Computer Interaction and Computer Graphics — Project Proposal
Group members: Ahsan Adil, Hamza Malik, Maheen Munir
Submission: 5 December 2026

## 1. Problem

Students in an introductory computer graphics course learn lighting and shading as formulas and parameter names: light direction, intensity, diffuse and specular terms, shininess, flat, Gouraud and Phong shading. Professional tools such as Blender or Unity expose these parameters, but they are dense editors built for experts. A novice changes a value, sees something change, and still cannot say why. Textbook figures are static and cannot answer "what happens if I move the light here?". We believe the gap between the numbers and what they look like is a real learning problem. We will check this belief with short interviews before we build. We do not assume it is proven.

## 2. Background, motivation and users

Our primary users are introductory graphics students, such as our own classmates, and novice digital artists. They have basic computer skills but little 3D experience. They usually work on a laptop with a webcam and may have no dedicated GPU. Secondary users are instructors who want a quick visual demonstration in class.

The course covers lighting and shading (Week 14), and Lab 14 asks students to compare flat, Gouraud and Phong shading and to study how light type, intensity and shadows change a scene. LumaLab turns that lab into a guided interactive experience. We are also motivated by the HCI question in the project list (items 6 and 26): how do webcam hand gestures compare with conventional controls for positioning something in 3D?

## 3. Objectives, scope, features and constraints

**Objectives.** (1) Make the link between lighting/shading parameters and their visual result directly observable. (2) Guide learners through short challenges with useful feedback that adapts to the learner. (3) Compare gesture and conventional input for light positioning, honestly and with real measurements.

**Core features.**

- One real-time 3D scene: three procedural objects (sphere, cube, torus knot) on a platform, with a movable main light, a fixed fill light, shadows and a visible light marker.
- Light control: direction (azimuth and elevation), intensity, and light type (spot, point, directional).
- Surface control for each object: flat, Gouraud and Phong shading written by us in GLSL, compared against a physically based material; matte or glossy finish.
- Bounded orbit and zoom camera, click to select an object, sliders, buttons and full keyboard support.
- Explore mode and three guided challenges: place a shadow in a marked area; match a reference light; reproduce a requested surface appearance.
- A reference/current comparison toggle, separate "reset view" and "reset challenge" controls, and an animated light sweep with play/pause.
- Optional webcam mode: pinch thumb and index finger to grab the light, move the hand to move it, release to drop it.

**Out of scope.** Accounts, servers, cloud processing, model import, a general 3D editor, multi-hand or full-body gestures, voice, chatbots and mobile support.

**Constraints.** Three members and a short development window. The app runs completely offline in a desktop browser. Every task must be possible without a camera, and the gesture feature only ships if it passes a reliability test early in development.

## 4. How LumaLab is intelligent

LumaLab's intelligence is mainly **adaptive**, with a **predictive** element. It runs entirely on the user's device and does not use a large language model.

1. **Learner model.** For each concept (light direction, intensity, specular highlights, shading models), LumaLab estimates how well the learner has mastered it, using a simplified Bayesian Knowledge Tracing model. Every challenge attempt updates the estimate.
2. **Adaptive guidance and difficulty.** Hints become more specific step by step: first a general reminder, then a direction ("the light needs to come from further left"), then a visual cue in the scene. Matching tolerances tighten as mastery grows, and the app predicts which concept the learner is weakest in and recommends the next challenge.
3. **Misconception detection.** Rules over the attempt history recognise common errors, for example moving the light toward where the shadow should fall (instead of opposite to it), or raising intensity to fix what is really a direction error. The learner then gets a targeted explanation instead of a generic "try again".
4. **Adaptive gesture input.** Hand landmarks come from a pre-trained on-device model (MediaPipe Hand Landmarker; we did not train it). Our logic calibrates the pinch threshold to each user's hand size and distance, and uses a One Euro filter whose smoothing adapts to hand speed: steady when still, responsive when moving. If tracking keeps failing or produces accidental grabs, the app suggests switching to sliders.
5. **Frustration-aware help.** Repeated quick failed attempts, frequent resets or long idle periods are treated as signs of frustration, and the app offers help. We infer this only from interaction behaviour, never from the user's face.

**Extent.** The intelligence is deliberately limited. It is transparent rule-based and probabilistic logic that we can explain and test, not a black box. The user stays in control: hints can be dismissed, gesture mode is optional, and the learner profile can be cleared at any time.

## 5. Accessibility, inclusivity and HCI principles

- **Norman's principles:** visible light marker and selection outline (visibility and feedback), natural mapping of hand or slider movement to light movement, consistent controls across modes, constraints on light ranges, and clear recovery through separate resets.
- **Shneiderman's golden rules:** informative feedback on every action, easy reversal, internal locus of control, and low memory load (the reference stays one toggle away).
- **Accessibility:** every action works with keyboard and click, with no dragging required (WCAG 2.2 dragging-movements criterion); gestures are never the only way to do something (motion-actuation criterion); selection and results use text and shape, not only colour; focus is always visible; reduced-motion preferences pause animation; text scales with browser zoom.
- **Inclusivity:** the app runs on modest laptops, needs no camera and no internet, and explanations use plain language.
- **Validation:** we will interview potential users, do a peer walkthrough of a prototype, and run short usability sessions measuring task success, time, errors and ease ratings. We will then fix the problems found and retest.

## 6. Ethical and privacy concerns

- **Camera:** off by default, turned on only by the user, and processed live in the browser. Frames and hand landmarks are never uploaded, recorded or stored, and the camera stops as soon as gesture mode is turned off.
- **Learner profile:** mastery estimates are stored only in the browser, and a "forget me" button deletes them. There is no account and no tracking.
- **Fairness:** hand tracking may work less well for some skin tones, lighting conditions or motor abilities. This is one reason conventional controls are always available, and we will report any differences we observe.
- **Honest feedback:** a passed check means the scene matches the target, not that the learner fully understands the concept. The app will say so.
- **Study ethics:** participants give consent, data is anonymised, no video is recorded, and we will not overclaim from a small sample.

## 7. How the interface evolves as it learns about users

Within a session and across visits on the same device, LumaLab adjusts hint specificity, tolerances, challenge order and gesture calibration to the individual learner. As the profile shows mastery, it moves the learner to harder targets and introduces less visible concepts, such as the difference between Gouraud and Phong highlights. In future, anonymised error patterns that learners choose to share could improve the misconception rules for everyone, but this version stores nothing outside the user's device.

## 8. Graphics aspects

LumaLab is built with WebGL through three.js. The graphics work covers:

- procedural geometry;
- model, view and projection transformations;
- a bounded orbit camera, and ray casting for picking objects;
- several light types with shadow mapping;
- flat, Gouraud and Phong shading written by us as GLSL shaders using the Blinn–Phong reflection model, compared against a physically based material;
- time-based animation of a light sweep;
- a geometric check of where a shadow falls, by intersecting light rays with the ground plane.

We will clearly separate library functionality from code we wrote ourselves, and credit every external asset and tool.
