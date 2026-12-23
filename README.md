# Ganon's Place

A small 3D hangout for Ganon, built with Vite and Three.js and deployable as a Cloudflare Worker. The viewer reads a glTF binary model and its animation clips, and exposes facial expression and mouth controls when the model has matching morph targets.

## Add Ganon's model

1. Export the model as a `.glb` file with its animations and any facial morph targets.
2. Put it at `public/models/ganon.glb`.
3. Run the app and use the animation and expression controls. Controls are enabled based on the animation clips and morph target names found in the model.

The quick expression buttons recognize common names such as `smile`, `happy`, `jawOpen`, `mouthOpen`, and `eyeWide`. The “Fine-tune face” section exposes every morph target if the model uses different names. Models without facial morph targets still load and play their animations; adding new facial geometry or morph targets requires editing the source model in a 3D tool such as Blender. No model or reference pictures were included in the starter repository.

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