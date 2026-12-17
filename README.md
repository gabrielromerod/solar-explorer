# Solar Explorer

Solar Explorer explains Southern California Edison (SCE) bills in plain English. Add a bill and it shows why the total changed, when electricity costs the most, what solar credits are worth, and whether a battery or solar panels would pay off.

[User flow](docs/design/user-flows.md) · [Design](DESIGN.md) · [API setup](docs/architecture/api-integration.md) · [Contracts](docs/architecture/contracts.md)

## Run it locally

You need Node.js 24, npm, and MongoDB 8.

```sh
npm ci
cp server/.env.example server/.env
npm run dev:api
```

In a second terminal, run `npm run dev` and open the address Vite prints. `/api/health` should return `{"status":"ok"}`.

PDF bills work without any keys. The map, address search, roof detection, photo reading, and email need the keys in [API setup](docs/architecture/api-integration.md). Without email keys, development uses a test account.

## How it works

1. The browser reads a PDF bill. The server sends photos and scanned PDFs to Meta to be read. Files are never stored.
2. Google finds the home and outlines its panels. The user confirms the count.
3. PVWatts estimates solar production.
4. Fixed rules in `shared/insights/` turn those values into advice, using the prices in `shared/rates/`. Each number shows its source.

Guests can analyze one bill. An account keeps several homes and their bill history.

## Commands

| Command            | What it does                                                  |
| ------------------ | ------------------------------------------------------------- |
| `npm run check`    | Checks formatting, lint, types, and the age of the SCE prices |
| `npm test`         | Tests rules, contracts, bill reading, and accounts            |
| `npm run test:e2e` | Builds the app and runs browser tests                         |
| `npm run build`    | Builds the frontend into `dist/`                              |
| `npm start`        | Serves the API and the built app                              |

Run `npx playwright install chromium firefox webkit` once before the browser tests. They use made-up bills and a stand-in for Google.

Tests create and remove their own MongoDB database. Set `TEST_MONGODB_URI` to use another server.

`npm run move:homes` copies homes saved by an older version into the current format. `node scripts/updateServiceArea.mjs` downloads SCE's approximate area from the California Energy Commission again.

## Deploy

Build, set the variables in [API setup](docs/architecture/api-integration.md), and run `NODE_ENV=production npm start` behind one HTTPS proxy. Before launch, check email delivery, key restrictions, daily quotas, and the date on the SCE price tables.
