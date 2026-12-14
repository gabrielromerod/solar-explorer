# Solar production API

Run `npm run dev:api` and `npm run dev` in separate terminals. Express reads `PVWATTS_API_KEY` from the server environment and falls back to the rate-limited public demo key for local testing. Set a server key and API rate limits before public deployment.

- `POST /api/solar/location` validates a five-digit US ZIP and returns the first place name and state from [Zippopotam.us](https://www.zippopotam.us/).
- `POST /api/solar/suggest` queries [Esri address suggestions](https://developers.arcgis.com/rest/geocode/suggest/) after 350 ms of idle typing and at least five characters. Prefilled bills do not trigger a search. Manual entry works when suggestions fail.
- `POST /api/solar/count` accepts a JPEG capture only when the homeowner requests an estimate. This feature requires an OpenAI API key. The response contains a nonnegative count or null for unclear imagery. Users can check and correct the estimate. The local workflow supports manual marks without a key.
- `POST /api/solar/roof` forwards the address to the [Census geocoder](https://geocoding.geo.census.gov/) after **Continue** on the shared address form. A single match supplies the standardized address, ZIP and approximate coordinates. The location centers [Esri World Imagery](https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer). The browser requests tiles directly. Marks count panels without measuring fit or shading.
- `POST /api/solar/estimate` validates the ZIP and settings, uses the first marked panel coordinates when available, then the captured center, matched address location or ZIP center, and requests [PVWatts V8](https://developer.nlr.gov/docs/solar/pvwatts/v8/). No bill, roof image or street address is sent.
- The form starts at 5 kW DC, 20° tilt and 180° azimuth. The server assumes standard modules, a fixed roof mount and 14% losses. ZIP coordinates cannot describe site-specific shading or roof geometry.
- The [adapter](../../server/solar.ts) maps ac_annual and the 12 January–December ac_monthly values to annualProduction and monthlyProduction, both in kWh. The [shared Zod contracts](../../shared/contracts/solar.ts) validate both ends. Invalid ZIP or settings return 400. Provider failures and incomplete results return 503 and can be retried.

Run `node --test server/solar.test.mjs src/charging.test.mjs` to check mappings and charging logic without network access.

## Bill reading and accounts

Use Node.js 24 and start both development servers. Digital PDFs are parsed in the browser. For scans and photos, install Tesseract with English data and ensure `tesseract` is on the API process PATH. The browser compresses pages to JPEG. The loopback API passes each page to Tesseract over stdin and returns text without saving the image. The app offers manual completion if reading fails.

Configure [MongoDB and Resend](../../README.md#mongodb) in the server environment or `server/.env`. Restart the API after changes.

- `OPENAI_API_KEY` enables a per-selection opt-in to the [Responses API](https://developers.openai.com/api/docs/guides/pdf-files). The server uses `OPENAI_MODEL` or `gpt-4.1-mini`, with storage disabled, and validates structured results against the shared bill schema. Anyone with access to a configured server could incur usage costs. Keep this development server local.
- [Better Auth magic links](https://better-auth.com/docs/plugins/magic-link) use the [configured account database](../../README.md#mongodb). For local testing at http://localhost:5173 without email credentials, a separate database and a local link identify a browser profile via a 30-day cookie. Anyone with that browser profile can reopen its local data. It does not verify email ownership.
- For email, set `RESEND_API_KEY`, `MAIL_FROM` for a verified sender, a persistent random `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL` matching the web origin. Open the link in the same browser and return to the original tab. The local account endpoint is disabled in production and when a mail API key is present.

## Account data

[Profile contracts](../../shared/contracts/profile.ts) validate home coordinates, saved bill data, charging preferences, solar estimates and the profile revision. The API reads the owner from the Better Auth session. A client cannot select another account by sending a different ID.

- `GET /api/account/profile` returns the profile or `null` for a guest. Responses are not cached.
- `PUT /api/account/profile` saves explicitly selected data in the account database. The owner and revision must match. A stale revision returns 409. Uploaded files, roof photographs and raw OCR text are excluded. Reports can contain addresses, amounts, usage, rates and household answers.
- The multiple-file gate runs in the UI. In production, cloud extraction and automatic panel counting additionally require a session. Express limits those endpoints together to 20 requests per account per hour. Local OCR is limited to 30 pages per minute per client IP. The overall production API limit is 120 requests per minute per IP. Limits are in memory per process.
- Use a single local reverse proxy that overwrites forwarded client IP headers, terminates HTTPS and forwards all paths to the Express loopback port. A multi-process deployment would need shared rate limits and shared persistent storage.

A saved solar estimate includes the home, PVWatts inputs, optional panel count and wattage, annual production and twelve monthly estimates. Saving another estimate replaces only that estimate. Opening it reads the saved values without calling PVWatts again. Roof imagery and comparison inputs are excluded.

## Charging with a bill

A plan stores one frequency, weekly or monthly, and a snapshot of its prices in cents per kWh. Weekly estimates use 52 weeks divided by 12. Monthly estimates use the entered count directly. For [SCE TOU-D 4–9 pm](https://www.sce.com/save-money/rates-financing/residential-rate-plans/time-of-use-plans), the planner combines delivery and generation from the same season and period. When both seasons appear, it starts with the season at the end of the statement. Each comparison repeats the selected day type. Energy estimates exclude fees, taxes and solar credits.

PVWatts output for the calendar month of the statement end is shown for matching homes. It cannot measure simultaneous surplus or the value of avoided imports. The 2025 Prologue Touring FWD uses [Honda’s published 85 kWh pack rating](https://hondanews.com/en-US/honda-automobiles/releases/release-28556cec8c60d45354dbdd1404019b30-2025-honda-prologue-specifications-features) as an estimate of available capacity.
