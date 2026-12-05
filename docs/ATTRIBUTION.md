# LumaLab attribution

| Component | Version | License | Source |
| --- | --- | --- | --- |
| three.js | 0.187.0 | MIT | [three.js license](https://github.com/mrdoob/three.js/blob/dev/LICENSE) |
| React and React DOM | 19.3.1 | MIT | [React license](https://github.com/react/react/blob/main/LICENSE) |
| Google MediaPipe Tasks Vision and bundled WebAssembly | 1.3.0 | Apache-2.0 | [npm release](https://www.npmjs.com/package/@mediapipe/tasks-vision/v/1.3.0), [MediaPipe license](https://github.com/google-ai-edge/mediapipe/blob/master/LICENSE) |
| Google MediaPipe Hand Landmarker model bundle | float16, revision 1 | Apache-2.0 | [Versioned model download](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task), [task and model information](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker#models), [Google hand tracking model card](https://storage.googleapis.com/mediapipe-assets/Model%20Card%20Hand%20Tracking%20%28Lite_Full%29%20with%20Fairness%20Oct%202021.pdf) |

The unmodified `app/public/mediapipe/hand_landmarker.task` is 7,819,105 bytes. Its SHA-256 is `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`. The two files with the `.wasm` extension total 29,873,086 bytes. With their JavaScript loaders, the four files total 30,547,038 bytes. The upstream [LICENSE](../app/public/mediapipe/LICENSE.txt) and the SDK's packaged `NOTICE`, copied to `app/public/mediapipe/wasm/NOTICE.txt` during asset prep, ship with the assets.

The spike uses the Web API documented by Google and the installed 1.3.0 declarations in `vision.d.ts`. The spike page's content security policy limits connections to its own origin and blocks the SDK's usage metrics endpoint. [Hand Landmarker Web API](https://developers.google.com/edge/mediapipe/solutions/vision/hand_landmarker?tab=Web) · [MediaPipe Tasks privacy notice](https://developers.google.com/edge/mediapipe/solutions/privacy)

The speed-adaptive smoothing follows the One Euro filter described by Géry Casiez, Nicolas Roussel and Daniel Vogel (CHI 2012). [Paper](https://doi.org/10.1145/2207676.2208639)

Codex implemented and tested the T5a spike, including the filter, pinch machine, calibration, camera adapter, trial recorder and build wiring. The team runs and records the hardware gate.
