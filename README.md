# Lumen

An AI image studio: type a prompt and watch the frame develop, or drop in a photo and describe an edit.

**Live site: https://immcrab.github.io/Imagegen/**

## How it works

The whole render pipeline runs in the browser — no server. Free text-to-image uses the
keyless SANA endpoint; adding a free [Pollinations key](https://enter.pollinations.ai/keys)
unlocks FLUX generation (with a live low-res draft pass) and FLUX instruction editing.
The key is stored in `localStorage` and sent straight to Pollinations with each render.

## Develop

```bash
npm ci
npm run dev          # http://localhost:3000
```

## Deploy

Every push to `main` builds a static export and deploys it with GitHub Actions
(`.github/workflows/pages.yml`):

```bash
npm run build:pages  # output: out/
```

The base path is derived from the repository name, or set `PAGES_BASE_PATH` to override it.

`npm start` only serves a regular `npm run build`; after `build:pages` the export in `out/`
is served by any static file server instead.
