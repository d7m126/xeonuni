# Trainee Learning Journey Tracker

A web app that helps a company plan, follow and improve each trainee's learning. English and Arabic.

> Login is not built yet. Until it is, run the app only on your own computer, with invented data. The one exception is a test site with invented data only (see `VIEW_AS_HOST` below), whose database is on the same server as the app. The commands below accept connections from this computer only.

## Run it

You need Node.js 22 and an internet connection (the first run downloads the font).

The app's data lives in PostgreSQL 16, so set the database up first:

```bash
npm install
cp .env.example .env    # the database's address; change it if yours differs
docker compose up -d --wait    # only if you have no PostgreSQL of your own
npm run db:migrate      # creates the tables
npm run db:seed         # deletes what is in them and loads sample data with invented people
npm run dev
```

Then open http://127.0.0.1:3000.

The dashboard needs `VIEW_AS=on` in `.env` (as in `.env.example`) and a database on this computer; its "View as" menu switches between the sample people until login is built.

For an online test site with invented data only, `VIEW_AS_HOST` names the one host where the menu also works; anyone with that link can read as anyone. Its database must be on the same server as the app, and its proxy must pass the original Host on. After setting it up, check that another name for the site gives "Page not found".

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

The tests never touch the development database. They use the PostgreSQL server at
`TEST_DATABASE_URL` (default `postgresql://postgres@127.0.0.1:5432/journey_test`): create that
database first, with a user that is allowed to create databases, because the tests make their own
and keep one named after it (`journey_test_playwright_suite` by default).
