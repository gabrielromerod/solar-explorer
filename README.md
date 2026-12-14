# Solar Explorer

Solar Explorer helps homeowners understand their electricity bills, estimate rooftop solar production and plan for home EV charging or power outages. Start with a PDF, a photo or manual entries.

[User flows](docs/design/user-flows.md) · [Design system](DESIGN.md) · [Design guide](docs/design.md) · [API setup](docs/architecture/api-integration.md)

## Local development

Use Node.js 24 and npm. Install dependencies and start the API in one terminal.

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

With a running MongoDB server, start the API in the first terminal using the following environment. Start Vite as usual in the second terminal.

```sh
MONGODB_URI=mongodb://127.0.0.1:27017 MONGODB_DB=solar_explorer npm run dev:api
```

Set these values on the server only. The database name defaults to `solar_explorer`. Local sign-in uses a separate database with a `_local` suffix. The API shares one MongoClient between [Better Auth](https://better-auth.com/docs/adapters/mongo) and the profile store. Its database user needs permissions to read, write and create indexes. A profile update matches the owner and revision in one atomic write. The adapter uses standalone-compatible operations.

Omitting `MONGODB_URI` keeps the existing SQLite setup. An unreachable configured MongoDB stops startup. Switching databases does not transfer accounts or profiles. Back up existing data before switching.

To exercise MongoDB in tests, set `TEST_MONGODB_URI` to a disposable instance for both `npm test` and `npm run test:e2e`. Each suite creates a uniquely named database and needs permission to drop it during cleanup.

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

For browser tests install Tesseract with English data and run `npx playwright install chromium firefox webkit` once. Then run `npm run test:e2e`. It builds the app and runs Playwright on port 4174 with a temporary SQLite database. With Microsoft Edge installed, `TEST_EDGE=1 npm run test:e2e` runs the same flows in Edge with dark mode and animations. Browser tests use synthetic bills, real local PDF and OCR readers, fixture map tiles and simulated solar responses. The email test intercepts the delivery request.

## Serving the build

Build with `npm run build`. Set the server environment according to [API setup](docs/architecture/api-integration.md) and start with `NODE_ENV=production npm start`. Express serves the built UI, sign-in callback and API on loopback. The port defaults to 3000. Set `PORT` to change it and `SOLAR_DATA_DIR` to choose a private persistent SQLite directory. Keep that directory outside the public build.

Before release, verify the HTTPS origin, email delivery, PVWatts quota, Tesseract installation and data retention settings on the target host. If enabling optional cloud reading, verify extraction and panel estimates with approved test data.
