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

1. The browser reads a PDF bill. The server sends photos and scanned PDFs to Meta’s [`muse-ember-1.1`](https://dev.meta.ai/docs/models). Solar Explorer does not store bill files. Meta [excludes Standard inputs from training](https://dev.meta.ai/legal/commitments) and [retains them as needed](https://dev.meta.ai/legal/terms-of-service) for operations, legal obligations and safety reviews. Section 4.4 gives no fixed number of days.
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

Follow the [launch guide](docs/launch.md) for settings, Google quotas, HTTPS, backups, price checks, and rollback.

## Sample home

Choose **Try a sample bill** to explore the [anonymized SCE bill](samples/sce-sample-bill.pdf). The app uses the [parsed bill](samples/sce-sample-bill.json) and an illustrated 20-panel roof. Sample starts are limited to five per minute per IP and leave the guest allowance intact. Sample answers stay in the current tab and are never saved to an account.

The [Riverside example](samples/riverside-solar.json) uses [PVWatts V8](https://developer.nlr.gov/docs/solar/pvwatts/v8/) hourly output retrieved December 17, 2026 near central Riverside (33.98, −117.38). The app scales a 1 kW model to the example array, with a 20° south-facing roof and 14% losses. The fictional address is never looked up. **Check your own roof** uses the normal address and roof services while keeping the example bill separate.

## License

The software is available under the [MIT License](LICENSE). Google data, PVWatts data and SCE tariffs are excluded from the software license. Each provider’s own terms apply.
