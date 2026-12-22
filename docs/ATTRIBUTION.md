# Credits and licences

## Libraries and assets

| Component | Use | Licence |
| --- | --- | --- |
| React and React DOM 19.3.1 | Interface and controls | [MIT](https://github.com/react/react/blob/main/LICENSE) |
| three.js 0.187.0 | WebGL renderer, geometry, camera controls and PBR materials | [MIT](https://github.com/mrdoob/three.js/blob/dev/LICENSE) |
| Google MediaPipe Tasks Vision 1.3.0 | Hand tracking and WebAssembly runtime | [Apache 2.0](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE) |
| Google [Hand Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker) | Pretrained [float16 model, revision 1](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task) | [Apache 2.0](../app/public/mediapipe/LICENSE.txt) |
| [Lexend](https://github.com/googlefonts/lexend) and [Atkinson Hyperlegible Next](https://github.com/googlefonts/atkinson-hyperlegible-next) | Locally hosted variable fonts from Fontsource | SIL Open Font License 1.1 |

The [build script](../app/scripts/copy-gesture-wasm.mjs) copies the MediaPipe runtime and its NOTICE file into the site. The [package manifest](../app/package.json) lists development tools and dependency versions.

The landing image is a capture of LumaLab’s own scene. The studio generates the geometry and uses custom GLSL for Flat, Gouraud and Phong shading.

## Methods

Palm smoothing follows the [One Euro filter](https://gery.casiez.net/1euro/) by Géry Casiez, Nicolas Roussel and Daniel Vogel (CHI 2012, DOI 10.1145/2207676.2208639). The tutor uses a simplified Bayesian knowledge tracing model. Its probabilities are fixed parameters chosen for this project.

## AI assistance

The team used Claude Code for planning, project setup, architecture, review and documentation. OpenAI Codex helped implement and test the application, review changes and edit the documentation. GPT-6.2 Sol contributed to pinch detection and studio integration. The team made the design decisions, reviewed the work and ran the physical camera trials.
