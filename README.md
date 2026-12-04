# Lumen

An AI image studio: type a prompt and watch the frame develop, or drop in a photo and describe an edit.

**Live site: https://gen.owenis.me/** — browser visits to the [github.io project page](https://immcrab.github.io/Imagegen/) redirect here.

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
instead. The workflow records the export's own base path and then checks the deployed
site actually serves those assets.

### Custom domain

The site is published at `gen.owenis.me` over HTTPS:

- DNS: `CNAME gen → immcrab.github.io`, DNS-only (no CDN proxy) so GitHub can issue the
certificate.
- GitHub Pages: the custom domain and "Enforce HTTPS" live in the repository's Pages
settings (or the Pages API). Publishing from Actions ignores CNAME files, so that
setting has to be made there — the file alone does not route the domain.
- `public/CNAME` records the domain in the repository and selects root-relative asset
paths for the build.

`npm start` only serves a regular `npm run build`; after `build:pages` the export in `out/`
is served by any static file server instead.
