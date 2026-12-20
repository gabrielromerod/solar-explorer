# Solar Explorer

Why is the electric bill still high when the roof has solar panels? Solar Explorer helps Southern California Edison (SCE) customers see **when they buy power**, what their exports earn and which changes might lower next month's bill.

[Watch the 30-second walkthrough](docs/showcase/solar-explorer.mp4) · [Read the sample bill](samples/sce-sample-bill.pdf) · [Run locally](#run-it-locally)

![The sample report estimates $5–$7 in monthly savings from shifting four weekly dryer loads outside 4–9 pm.](docs/showcase/today.png)

## Try the same example

Choose **Try a sample bill**, accept the [illustrated roof](docs/showcase/roof.png) and enter [four evening dryer loads a week](docs/showcase/evening.png). Choose **No** for both the electric car and the home battery. Open **See my summary**. No account, personal file or provider key is needed for this example.

| What did the utility measure?                                                                       | What did the house use directly?                                                                      |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [![Bill with 29% of grid purchases from 4 to 9 pm](docs/showcase/bill.png)](docs/showcase/bill.png) | [![Solar estimate separating home use and exports](docs/showcase/solar.png)](docs/showcase/solar.png) |
| SCE reports power bought and sent back.                                                             | PVWatts helps estimate the solar power used before it reached the meter.                              |

[Start screen](docs/showcase/start.png) · [Compare upgrades](docs/showcase/upgrades.png) · [Mobile report](docs/showcase/phone.png)

The example uses one household's anonymized bill and a modeled roof. The timing and savings estimates depend on the answers, rate plan and season.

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

## Architecture

React and TypeScript run in the browser. Express on Node.js 24 uses the same Zod contracts as the client. Better Auth manages sessions. MongoDB stores saved homes and monthly reports.

[The live site](https://solarexplorer.top) supports digital SCE PDFs, sample reports, manual panel counts and email sign-in. Google lookups and Meta scan reading in the diagram are optional and disabled on this host.

```mermaid
flowchart LR
  B["React · PDF.js"] -->|HTTPS| N
  B -->|Address search and map| G["Google Maps and Places"]
  subgraph VM["Shared VM"]
    N["nginx · Solar hostname"] --> A["Express · Better Auth"]
    A --> M[(MongoDB)]
  end
  A --> S["Google Geocoding and Solar"]
  A --> P["PVWatts"]
  A -->|Photos and scans| T["Meta"]
  A -->|Sign-in links| R["Resend"]
```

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
| `npm run build`    | Builds the frontend in `dist/` and the API in `dist-server/`  |
| `npm start`        | Serves the latest build. Run `npm run build` first            |

Run `npx playwright install chromium firefox webkit` once before the browser tests. They use made-up bills and a stand-in for Google.

Tests create and remove their own MongoDB database. Set `TEST_MONGODB_URI` to use another server.

`npm run move:homes` copies homes saved by an older version into the current format. `node scripts/updateServiceArea.mjs` downloads SCE's approximate area from the California Energy Commission again.

## Release checks

[CI](.github/workflows/ci.yml) tests changes against MongoDB 8 and Chromium. Scheduled runs add Firefox and WebKit. Passing main builds produce a checksummed archive for review. [Infrastructure checks](.github/workflows/infra.yml) use a mock Google provider. Hosted jobs are gated while the repository is private. See [Actions setup](docs/launch.md#github-actions) for activation and storage controls.

## Deployment

Follow the [launch guide](docs/launch.md) for settings, Google quotas, HTTPS, backups, price checks, and rollback.

## Sample home

Choose **Try a sample bill** to explore the [anonymized SCE bill](samples/sce-sample-bill.pdf). The app uses the [parsed bill](samples/sce-sample-bill.json) and an illustrated 20-panel roof. Sample starts are limited to five per minute per IP and leave the guest allowance intact. Sample answers stay in the current tab and are never saved to an account.

The [Riverside example](samples/riverside-solar.json) uses [PVWatts V8](https://developer.nlr.gov/docs/solar/pvwatts/v8/) hourly output retrieved December 17, 2026 near central Riverside (33.98, −117.38). The app scales a 1 kW model to the example array, with a 20° south-facing roof and 14% losses. The fictional address is never looked up. **Check your own roof** uses the normal address and roof services while keeping the example bill separate.

## License

The software is available under the [MIT License](LICENSE). Google data, PVWatts data and SCE tariffs are excluded from the software license. Each provider’s own terms apply.
