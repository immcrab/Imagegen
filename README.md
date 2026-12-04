# Lumen

An AI image studio: type a prompt and watch the frame develop, or drop in a photo and describe an edit.

**Live site: https://gen.owenis.me/** (the [github.io project page](https://immcrab.github.io/Imagegen/) serves the same build)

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
When `public/CNAME` names a custom domain the export is built for that domain's root
instead.

### Custom domain

The site is published at `gen.owenis.me`:

- DNS: `CNAME gen → immcrab.github.io` (DNS-only, no CDN proxy, so GitHub can issue
the certificate).
- GitHub Pages: custom domain `gen.owenis.me`, HTTPS enforced. The repository's
`public/CNAME` file keeps both the export and the Pages setting in sync.

`npm start` only serves a regular `npm run build`; after `build:pages` the export in `out/`
is served by any static file server instead.
