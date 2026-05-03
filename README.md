# mAth-xel

mAth-xel is a playful math facts practice app with a hockey reward game. The name is a play on Axel and math.

## Local Development

```sh
npm install
npm run dev
```

## Production Build

```sh
npm run build
```

The static build is written to `dist`.

To preview the production build locally:

```sh
npm run preview
```

## Cloudflare Pages

Recommended Cloudflare Pages settings:

- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: repository root

The app is a static Vite build and does not require Cloudflare Functions. PWA
install metadata, icons, and the offline service worker are emitted into `dist`
as static files during the build.

## Release QA

Before publishing, run:

```sh
npm test
npm run build
```

Then preview `dist` and spot-check desktop, iPad portrait, and iPad landscape
layouts. The app stores players, settings, team choice, setup, and high scores
in browser local storage, so refresh checks should preserve local app state.
