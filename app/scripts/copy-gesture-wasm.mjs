import { copyFile, mkdir, readdir } from 'node:fs/promises';

const source = new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url);
const destination = new URL('../public/mediapipe/wasm/', import.meta.url);
const files = await readdir(source, { withFileTypes: true });
await mkdir(destination, { recursive: true });
// FilesetResolver needs both the loader and the binary with their original names.
for (const file of files) {
  if (file.isFile() && /\.(js|wasm)$/.test(file.name)) {
    await copyFile(new URL(file.name, source), new URL(file.name, destination));
  }
}
await copyFile(new URL('../NOTICE', source), new URL('NOTICE.txt', destination));
