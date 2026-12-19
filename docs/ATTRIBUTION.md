# LumaLab attribution

| Component | Version | License | Source |
| --- | --- | --- | --- |
| three.js | 0.187.0 | MIT | [three.js license](https://github.com/mrdoob/three.js/blob/dev/LICENSE) |
| React and React DOM | 19.3.1 | MIT | [React license](https://github.com/react/react/blob/main/LICENSE) |
| Google MediaPipe Tasks Vision and bundled WebAssembly | 1.3.0 | Apache-2.0 | [npm release](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.3.0), [MediaPipe license](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE) |
| Google MediaPipe Hand Landmarker model bundle | float16, revision 1 | Apache-2.0 | [Versioned model download](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task), [task and model information](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker#models), [Google hand tracking model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Hand%20Tracking%20%28Lite_Full%29%20with%20Fairness%20Oct%202021.pdf) |

MediaPipe 1.3.0's `FilesetResolver.forVisionTasks(path, false)` selects the classic loader for both delegates. Its JavaScript and WASM total 15,273,490 bytes. The upstream [LICENSE](../app/public/mediapipe/LICENSE.txt) and the SDK's packaged notice ship with the assets.

| File under `app/public/mediapipe/` | Bytes | SHA-256 |
| --- | ---: | --- |
| `hand_landmarker.task` | 7,819,105 | `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1` |
| `wasm/vision_wasm_internal.js` | 336,957 | `63ccda62678e13d5070d638e067406717c299a6e72936979d7c6efc4ae9c272d` |
| `wasm/vision_wasm_internal.wasm` | 14,936,533 | `c17c385bfc0000852dacf350f92c19a0e4bc353c2e17d96a866259bc9f68fe8e` |
| `wasm/NOTICE.txt` | 1,363,782 | `62b454ca2d54c648503d8b90f0143a223ca1152b328b3fb4a7c13286f6a574ff` |
| `LICENSE.txt` | 12,331 | `8707eef0533987efc5b155d64761eeb6e20793f50b9bd1a68dad1cf4719d0ed8` |

The studio and development spike use the Web API documented by Google and the installed 1.3.0 declarations in `vision.d.ts`. Both pages restrict connections to the local origin to block the SDK's usage metrics endpoint. [Hand Landmarker Web API](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web) · [MediaPipe Tasks privacy notice](https://developers.google.com/edge/mediapipe/solutions/privacy)

The speed-adaptive smoothing follows the One Euro filter described by Géry Casiez, Nicolas Roussel and Daniel Vogel (CHI 2012). [Paper](https://doi.org/10.1145/2207676.2208639)

Codex implemented and tested the T5a spike, including the filter, pinch machine, calibration, camera adapter, trial recorder and build wiring. Codex also implemented the T5b-1 hardening and verification helpers. GPT-6.2 Sol implemented the T5b-1.1 pinch fix and T5b-2 studio integration with tests. Codex reviewed the changes, documented the implementation and ran independent browser checks. The team runs and records the hardware trials.
