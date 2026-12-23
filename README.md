# Ganon's Place

A small 3D hangout for Ganon, built with Vite and Three.js and deployable as a Cloudflare Worker. The viewer reads a glTF binary model and its animation clips, and exposes facial expression and mouth controls when the model has matching morph targets.

## Add Ganon's model

1. Convert the Meshy FBX export. This needs Blender's Python module (`pip install bpy`):

   ```sh
   python tools/convert-ganon.py path/to/All_animation.fbx ganon-raw.glb
   npm run optimize-model -- ganon-raw.glb public/models/ganon.glb
   ```

   The first command reduces the mesh to about 60,000 triangles and gives the clips readable names. The second compresses the geometry and textures.
2. `public/models/*.glb` is ignored by git, so the model is not published with the source. Keep your own copy; `npm run deploy` uploads the one on your computer.
3. Run the app and use the animation and expression controls. Controls are enabled based on the animation clips and morph target names found in the model.

The quick expression buttons recognize common names such as `smile`, `happy`, `jawOpen`, `mouthOpen`, and `eyeWide`. Without a single happy shape, the Happy button combines `mouthOpen`, `tongueOut` and `squint`. Surprised combines `browUp` and `mouthOpen` the same way, and Curious uses `browUp` and `earsUp`. A model with `squint` and `blink` shapes also blinks by itself. Stroke Ganon with a mouse or finger to pet him, or press Pet Ganon: he squints, folds his ears, pants, and then plays the clip whose name contains `wiggle`. Give a treat drops a biscuit and plays the clip whose name starts with `Eat`. The “Fine-tune face” section exposes every morph target if the model uses different names. Models without facial morph targets still load and play their animations; adding new facial geometry or morph targets requires editing the source model in a 3D tool such as Blender. No model or reference pictures were included in the starter repository.

To add the cats later, add their GLB files under `public/models/` and extend the pet details and model selection in `src/main.js`.

## Develop

```sh
npm install
npm run dev
```

Vite serves the local app at the URL it prints. For a local preview using the Cloudflare Worker asset configuration:

```sh
npm run preview:worker
```

## Deploy to Cloudflare

Sign in to Wrangler once with `npx wrangler login`, then run:

```sh
npm run deploy
```

`wrangler.jsonc` serves the production build from `dist/` as Worker static assets. Configure your custom domain for the deployed Worker in the Cloudflare dashboard.