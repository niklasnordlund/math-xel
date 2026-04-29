# Math-xel

Math-xel is a playful math facts practice app with a hockey reward game. The name is a play on Axel and math.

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

## Cloudflare Pages

Recommended Cloudflare Pages settings:

- Build command: `npm run build`
- Build output directory: `dist`
- Root directory: repository root

Later slices will add PWA install support and offline caching.

