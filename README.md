# LumaLab

[Open the studio](https://lumalab-studio.pages.dev/studio/) · [Project site](https://lumalab-studio.pages.dev/)

Where does a shadow go when you move a lamp to the right? LumaLab lets you try it in a browser. Move the light around a sphere, a cube and a torus knot, then compare how each surface catches the light.

![A spotlight illuminates the sphere, cube and torus knot in LumaLab](app/src/landing/studio.jpg)

## Try it

In **Explore**, select the sphere and switch its finish from glossy to matte. Watch the bright spot as you move the light. Switch between Flat, Gouraud, Phong and PBR to see how the shading changes. You can also run a sweep to move the lamp at a steady speed.

In **Challenges**, aim the sphere’s shadow into a ring, match a reference light or reproduce a surface. Choose **Check** to get feedback. The tutor uses your attempts to suggest what to practise next. Return to Explore to pick up where you left off.

## Controls

Drag the scene to orbit, scroll to zoom or press `R` to reset the view. Select an object in the scene or from the list. The lighting plot and sliders work without a camera.

| Keys | Action |
| --- | --- |
| `1`, `2`, `3` | Select the sphere, cube or torus knot |
| `0` or `Esc` | Clear the selection |
| `←` / `→` and `↑` / `↓` | Change direction and height in 5° steps |
| `+` / `−` | Adjust brightness by 0.1× |

Focused form controls keep their own keyboard navigation. Light shortcuts work in the current view.

### Optional hand control

On HTTPS or localhost, open **Hand control** and select **Enable camera**. Choose **Use defaults** or follow the nine calibration steps. Face the light and keep your hand against a plain background. The information button opens the gesture list and pauses input.

| Pose | Action |
| --- | --- |
| Open palm | Release and prepare for the next command |
| Pinch and move | Adjust light direction and height |
| Point with one finger | Select the next object |
| Thumbs up | Change light type |
| V sign | Change shading |
| Raise index, middle and ring fingers | Toggle matte and glossy |
| Make a fist and move | Orbit the view |
| Raise index and little fingers | Zoom in |
| Extend thumb and little finger | Zoom out |

For a command such as zoom, show an open palm for 0.3 seconds, then hold the pose for half a second. Wait one second before rearming. The scene label shows what the camera recognises. The panel confirms when the command takes effect.

Video and landmarks stay on your device and are never saved. **Stop camera** or hide the tab to end the session. Collapsing the panel leaves the camera on.

## Run locally

Use a browser with WebGL 2. Install Git and [proto](https://moonrepo.dev/proto), then run these commands from the repository root.

```sh
proto use
cd app
pnpm install --frozen-lockfile
cd ..
moon run app:dev
```

Open [the local studio](http://localhost:5173/studio/). The [toolchain file](.prototools) pins Node, pnpm and moon. On Windows, make sure the proto tools appear before other Node or Corepack installations on PATH.

### Checks and offline demo

```sh
moon run app:check
cd app
pnpm exec playwright install chromium
cd ..
moon run app:e2e -- --workers=2
```

The first command checks formatting, lint and types, runs unit tests and builds both pages. Install Chromium once for the browser tests.

To prepare for an offline demo, run `moon run app:build` while the tools and dependencies are available. From `app/` run `pnpm preview` and open [the preview](http://localhost:4173/). Keep the terminal open. The build in `app/dist/` includes the fonts, hand model and WebAssembly files. Serve it over local HTTP so the browser can load those assets.

## Project

Ahsan Adil, Hamza Malik and Maheen Munir built LumaLab for CS-337 Human Computer Interaction and Computer Graphics. The app uses React, TypeScript, three.js and MediaPipe. Vite builds the two pages that [GitHub Actions](.github/workflows/deploy.yml) deploys to Cloudflare Pages.

[How it works](docs/ARCHITECTURE.md) · [Credits and licences](docs/ATTRIBUTION.md) · [Original proposal (PDF)](docs/proposal/LumaLab_Proposal.pdf)
