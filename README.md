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

## Start the database

The app's data will live in PostgreSQL 16. The pages do not read from it yet.

```bash
cp .env.example .env    # the database's address; change it if yours differs
docker compose up -d --wait    # only if you have no PostgreSQL of your own
npm run db:migrate      # creates the tables
npm run db:seed         # deletes what is in them and loads invented sample data
```

With your own PostgreSQL, create an empty database first and put its address in `.env`.

Do not seed through an SSH tunnel: its `localhost` address looks local but deletes a remote database.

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
