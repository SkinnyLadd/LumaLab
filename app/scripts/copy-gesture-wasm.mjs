import { copyFile, mkdir, rm } from 'node:fs/promises';

const source = new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url);
const destination = new URL('../public/mediapipe/wasm/', import.meta.url);
await mkdir(destination, { recursive: true });
// forVisionTasks(path, false) selects the classic loader and binary for either delegate.
for (const extension of ['js', 'wasm']) {
  const file = `vision_wasm_internal.${extension}`;
  await copyFile(new URL(file, source), new URL(file, destination));
  // Remove stale generated assets when upgrading from the earlier copy-all script.
  await rm(new URL(`vision_wasm_module_internal.${extension}`, destination), { force: true });
}
await copyFile(new URL('../NOTICE', source), new URL('NOTICE.txt', destination));
