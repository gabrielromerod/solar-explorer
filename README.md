# Solar Explorer

[**Open Solar Explorer**](https://solarexplorer.top) · [Watch the project pitch](https://drive.google.com/file/d/1LOp0JXfDqnbUa0gDkFk7Nl5LxNw3zxBS/view?usp=sharing) · [30-second demo](docs/showcase/solar-explorer.mp4) · [Sample PDF](samples/sce-sample-bill.pdf) · [Documentation](docs/README.md)

**Why am I still paying for electricity when I have solar panels?** Your Southern California Edison (SCE) bill shows what crossed the meter. It leaves out the solar electricity you used at home. Solar Explorer combines the bill with a roof model and your evening routine to explain the difference.

Start with **Try a sample bill** for a walkthrough without an account. For your own report, choose one digital SCE PDF under 1 MB with up to 10 pages. Photos and scanned bills are unavailable on the live site.

![The sample report estimates $5–$7 in monthly savings from shifting four weekly dryer loads outside 4–9 pm.](docs/showcase/today.png)

## Try the same example

Choose **Try a sample bill**, accept the [illustrated roof](docs/showcase/roof.png) and enter [four evening dryer loads a week](docs/showcase/evening.png). Choose **No** for both the electric car and the home battery. Open **See my summary**. No account, personal file or provider key is needed for this example.

| What did the utility measure?                                                                       | What did the house use directly?                                                                      |
| --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [![Bill with 29% of grid purchases from 4 to 9 pm](docs/showcase/bill.png)](docs/showcase/bill.png) | [![Solar estimate separating home use and exports](docs/showcase/solar.png)](docs/showcase/solar.png) |
| SCE reports power bought and sent back.                                                             | PVWatts helps estimate the solar power used before it reached the meter.                              |

[Start screen](docs/showcase/start.png) · [Compare upgrades](docs/showcase/upgrades.png) · [Mobile report](docs/showcase/phone.png)

The example uses one household's anonymized bill and a modeled roof. The timing and savings estimates depend on the answers, rate plan and season.

## From a bill to a decision

```mermaid
flowchart TD
  A["1 · Digital SCE bill"] --> B["2 · Confirm your home"]
  B -->|Solar| C["Check the roof and panel estimate"]
  B -->|No panels| D["Describe evening use"]
  C --> D
  D --> E["3 · Compare costs and options"]
  F["Riverside sample"] -->|Illustrated roof| D
  E -->|Personal reports only| H["Save monthly history"]
```

- **Bill.** Review grid purchases, export credits and time-of-use prices. Rejected digital files use no analysis allowance.
- **Roof.** Move the satellite map to the right building. Google outlines panel arrays. The app estimates a count from area and lets you correct it before modeling upgrades.
- **Report.** Compare moving laundry or EV charging with adding panels or a battery. The [calculation sequence](docs/architecture/system.md#how-the-roof-estimate-works) explains where the estimates come from.

Guests can revisit one bill. Use a passwordless email link to keep multiple homes and compare months. [See all paths and recovery options](docs/design/user-flows.md).

## Run it locally

You need Node.js 24, npm, and MongoDB 8.

```sh
npm ci
cp server/.env.example server/.env
npm run dev:api
```

In a second terminal, run `npm run dev` and open the address Vite prints. `/api/health` should return `{"status":"ok"}`.

The illustrated sample needs no external keys. For a production-style upload screen set `VITE_DIGITAL_ONLY=true` in `.env.local`. Development can optionally use a separate photo reader. Follow [API setup](docs/architecture/api-integration.md) for restricted Google keys, PVWatts and email. Localhost offers a test account when email is unconfigured.

## Architecture

React and TypeScript read the PDF in the browser with PDF.js. Express receives structured bill fields. Both sides validate shared Zod contracts. Better Auth handles sign-in, Resend delivers links and a separate authenticated MongoDB instance stores homes and history.

[System diagrams](docs/architecture/system.md) · [Contracts](docs/architecture/contracts.md) · [Design](DESIGN.md) · [Release checks and live QA](docs/showcase/README.md)

Advice comes from [deterministic rules](shared/insights/) using [SCE tariff data](shared/rates/). PVWatts models typical weather. The app does not measure actual generation, read live meter data or save the uploaded file.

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

The [local gate](scripts/verify-main.sh) checks the proposed main commit in a clean archive. [GitHub Actions](.github/workflows/ci.yml) runs on the public repository. A skipped or blocked job gives no test result. Only a reviewed commit can produce a retained delivery archive. Activation is manual.

[Deployment and quotas](docs/launch.md) · [Shared host and rollback](infra/shared/README.md) · [Read-only Terraform checks](infra/README.md)

## Sample home

Choose **Try a sample bill** to explore the [anonymized SCE bill](samples/sce-sample-bill.pdf). The app uses the [parsed bill](samples/sce-sample-bill.json) and an illustrated 20-panel roof. Sample starts are limited to five per minute per IP and leave the guest allowance intact. Sample answers stay in the current tab and are never saved to an account.

The [Riverside example](samples/riverside-solar.json) uses [PVWatts V8](https://developer.nlr.gov/docs/solar/pvwatts/v8/) hourly output retrieved December 17, 2026 near central Riverside (33.98, −117.38). The app scales a 1 kW model to the example array, with a 20° south-facing roof and 14% losses. The fictional address is never looked up. **Check your own roof** uses the normal address and roof services while keeping the example bill separate.

## License

The software is available under the [MIT License](LICENSE). Google data, PVWatts data and SCE tariffs are excluded from the software license. Each provider’s own terms apply. See [third-party notices](THIRD_PARTY_NOTICES.md) and the [terms and privacy source](src/Terms.tsx).
