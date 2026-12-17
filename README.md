# Solar Explorer

Solar Explorer helps homeowners understand their electricity bills, estimate rooftop solar production and plan for home EV charging or power outages. Start with a PDF, a photo or manual entries.

[User flows](docs/design/user-flows.md) · [Design system](DESIGN.md) · [Design guide](docs/design.md) · [API setup](docs/architecture/api-integration.md)

## Local development

Use Node.js 24, npm and a running [MongoDB](#mongodb) server. Install dependencies and start the API in one terminal.

```sh
npm ci
npm run dev:api
```

Start the frontend in a second terminal.

```sh
npm run dev
```

Vite forwards requests under `/api/` to Express at `http://127.0.0.1:3000`.
Open `/api/health` on the Vite URL to verify that both servers are running.
Expect `{"status":"ok"}`.

Open the local URL printed by Vite to [test each journey](docs/design/user-flows.md). Install Tesseract for local photo and scan reading. See [API setup](docs/architecture/api-integration.md) for optional services. The site and the web prototype share `src/App.tsx` and the global stylesheet `src/index.css`. Edit theme values in `src/styles/tokens.css`.

## MongoDB

The API and integration tests require MongoDB. For macOS, follow the [MongoDB installation guide](https://www.mongodb.com/docs/manual/tutorial/install-mongodb-on-os-x/). Start an installed Homebrew 8.0 service with `brew services start mongodb/brew/mongodb-community@8.0`.

Development defaults to `mongodb://127.0.0.1:27017`. Set `MONGODB_URI` explicitly for production. The API shares one MongoClient between [Better Auth](https://better-auth.com/docs/adapters/mongo) and the profile store. Its database user needs permission to read, write and create indexes. Profile updates check the owner and revision atomically. The API stops at startup if it cannot connect. Existing SQLite files are left untouched.

Tests use a unique temporary database on the local MongoDB service. Set `TEST_MONGODB_URI` to use another disposable server. Test credentials need permission to create and drop the temporary databases.

## Resend sign-in

Copy [server/.env.example](server/.env.example) to `server/.env` if it does not already exist. Both API start commands load this ignored file. Shell variables take precedence. Restart the API after editing.

1. Generate a persistent `BETTER_AUTH_SECRET` with `openssl rand -hex 32`. Keep it private.
2. Set `RESEND_API_KEY` to a sending key and `MAIL_FROM` to a sender on a [verified Resend domain](https://resend.com/docs/dashboard/domains/introduction).
3. Set `BETTER_AUTH_URL` to the web origin. For local testing, open `http://localhost:5173` and use the link in the same browser.

Leaving both email fields empty enables browser-local sign-in on localhost during development. This uses `solar_explorer_local`. Email sign-in uses `solar_explorer`. Set `MONGODB_DB` to change the base name. The two modes keep separate accounts and reports.

## Google Maps

The app uses two keys. Keep them in separate Google Cloud projects, and set daily
quotas in both.

1. **Browser key.** Enable [Maps JavaScript API](https://developers.google.com/maps/documentation/javascript/get-api-key)
   and [Places API (New)](https://developers.google.com/maps/documentation/places/web-service/op-overview).
   Allow only those two, and only this site's addresses. Set
   `VITE_GOOGLE_MAPS_KEY` in the root `.env.local`, then restart Vite or rebuild.
   Anyone can see this key.
2. **Server key.** Enable Geocoding API and Solar API. Allow only those two, and
   only the server's IP address. Set `GOOGLE_SERVER_KEY` in `server/.env`.

Without the browser key, people type their address and enter their panel count.
Without the server key, they can continue without a map.

`node scripts/updateServiceArea.mjs` downloads the utility outlines again. They
come from the [California Energy Commission](https://services3.arcgis.com/bWPjFyq029ChCGur/ArcGIS/rest/services/ElectricLoadServingEntities_IOU_POU/FeatureServer),
which says they are approximate.

### Saved roof photos and charging comparisons

Open **My profile → Open report**. A signed-in homeowner can save a photo with
editable marks in MongoDB. **Save draft** keeps the review with the home.
Only confirm the panel count after checking the marks. A saved draft has no
effect on the production estimate.

For seasonal charging costs, save an installed solar system and an EV plan for
the same home. Use a bill with complete SCE TOU-D-4-9PM seasonal rates. Set
`PVWATTS_API_KEY` in `server/.env` and restart Express for a dedicated quota.
The public demo key can run out. When hourly data is unavailable, the report
can reconstruct a typical day using saved monthly production and roof settings.
[Calculation assumptions](docs/architecture/api-integration.md#production-and-charging-scenarios)
and [review steps](docs/design/user-flows.md#compare-solar-and-ev-costs) explain
which values are estimates.

## Navigation

React Router and Express use the same [paths](shared/routes.ts). Open `/bill`, `/ev`, `/solar` or `/outage` directly. The URL selects the screen. React holds draft details and files in memory. Reloading a dependent screen without its inputs returns to the corresponding starting point. Open saved reports from your profile.

## API contracts

React and Express share one npm package. Define public request and response
schemas in [shared/contracts](shared/contracts/) and infer DTOs with Zod.
See [API architecture](docs/architecture/contracts.md) for validation boundaries
and a working example.

## Commands

- `npm start` runs Express and serves the built app when available.
- `npm run format` formats the project with Prettier.
- `npm run check` checks formatting, runs Oxlint, and checks TypeScript types.
- `npm run build` checks types and creates a frontend production build in `dist/`.
- `npm run preview` serves the production build locally.
- `npm run web:scan` runs Modern Web Guidance on `src/` and `index.html`.
  It fetches the latest CLI on demand and checks a subset of the guides.

## Dependency maintenance

Use `npm outdated` to review available updates and `npm audit` to check for
known vulnerabilities. Keep `@types/node` on the Node major in `.nvmrc`.
After updating packages, keep both npm manifests together and verify with
`npm ci`, `npm run check`, and `npm run build`.

## Verification

Run `npm test` for API contracts, authentication and calculation tests. Run `npm run check` for formatting, lint and types.

For browser tests install Tesseract with English data and run `npx playwright install chromium firefox webkit` once. Then run `npm run test:e2e`. It builds the app and runs Playwright on port 4174 with an isolated MongoDB database. With Microsoft Edge installed, `TEST_EDGE=1 npm run test:e2e` runs the same flows in Edge with dark mode and animations. Browser tests use synthetic bills, real local PDF and OCR readers, fixture map tiles and simulated solar responses. The email test intercepts the delivery request.

## Serving the build

Build with `npm run build`. Set the server environment according to [API setup](docs/architecture/api-integration.md) and start with `NODE_ENV=production npm start`. Express serves the built UI, sign-in callback and API on loopback. The port defaults to 3000. Set `PORT` to change it.

Before release, verify the HTTPS origin, email delivery, PVWatts quota, Tesseract installation and data retention settings on the target host. If enabling optional cloud reading, verify extraction and panel estimates with approved test data.
