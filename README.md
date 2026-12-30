# Trainee Learning Journey Tracker

A web app that helps a company plan, follow and improve each trainee's learning. English and Arabic.

> Login is not built yet. Until it is, run the app only on your own computer, with invented data. The commands below accept connections from this computer only.

## Run it

You need Node.js 22 and an internet connection (the first run downloads the font).

```bash
npm install
npm run dev
```

Then open http://127.0.0.1:3000.

## Change how it looks and reads

| To change | Edit |
|---|---|
| Colors and corner roundness | `src/styles/theme.css` |
| Logo | `public/logo.svg` (or the path in `src/config/brand.ts`) |
| Interface text, including the app's name | `messages/en.json` and `messages/ar.json` |

## Check it

```bash
npm run lint
npm run typecheck
npx playwright install chromium   # once, for the tests
npm test                          # both languages, computer and phone sizes
```
