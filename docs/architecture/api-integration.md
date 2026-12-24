# API setup

[Architecture diagrams](system.md) · [Error contract](contracts.md#one-error-contract) · [Production settings](../launch.md#1-settings)

The browser calls Maps JavaScript and Places. Express calls Google Geocoding, Solar and PVWatts through `server/clients/`. Better Auth sends email through Resend. The live build uses `VITE_DIGITAL_ONLY=true` and has no Meta key.

| Provider                       | Used for                    | Variable                                | Limit                                            |
| ------------------------------ | --------------------------- | --------------------------------------- | ------------------------------------------------ |
| Google Maps JavaScript, Places | Map, address search         | `VITE_GOOGLE_MAPS_KEY`                  | Daily quota in Google Cloud                      |
| Google Geocoding, Solar        | Building location, panels   | `GOOGLE_SERVER_KEY`                     | Geocoding 100/day in Cloud, Solar 300/day in app |
| PVWatts V8                     | Solar production            | `PVWATTS_API_KEY`                       | 900 an hour                                      |
| Meta Model API                 | Optional development reader | `META_API_KEY`, `META_MODEL` (optional) | 300 a day                                        |
| Resend                         | Sign-in email               | `RESEND_API_KEY`, `MAIL_FROM`           | Provider plan limits                             |
| MongoDB                        | Accounts, homes, limits     | `MONGODB_URI`, `MONGODB_DB`             | None                                             |
| Better Auth                    | Sessions                    | `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` | None                                             |

`VITE_GOOGLE_MAPS_KEY` goes in `.env.local`, because the browser uses it. Put `VITE_DIGITAL_ONLY` there as well for a production-style build. Local server credentials go in `server/.env`. Restart the server after a change. Shell variables win over both files.

See [visitor limits](system.md#which-limit-applies) and [Cloud quotas](../launch.md#2-google-keys-and-quotas). Browser quotas are enforced in Google Cloud. Rebuild after changing any public Vite value.

## Google keys

Production uses two [restricted keys](https://developers.google.com/maps/api-security-best-practices) in one project. Development has its own credentials. Restrict the browser key to Maps JavaScript and Places, and to this site's addresses. Restrict the server key to Geocoding and Solar, and to the server's IP address. Set daily quotas in Google Cloud as well, because budget alerts don't stop spending.

Google Solar returns the outline of existing panel areas, not a count. The app divides the area by 1.96 m², a typical 400 W panel, and asks the user to confirm. Outlines are never stored. Don't show Google data beside another provider's map.

## PVWatts

The client requests a 1 kW model for the selected point with 14% losses, then scales by [400 W per panel](../../shared/rates/assumptions.ts). The slope and direction come from Google's model of that building, in `server/clients/roofPlanes.ts`:

- **Homes with panels** use the sides of the roof under the panels Google detected, weighted by area.
- **Homes without detected panels** use the sides where Google would place the first 15.
- **Up to four sides** are estimated, each with its own PVWatts request, and added up by their share.
- **Without a model**, or when Google can't be reached, the app assumes 20° facing south and says so beside the number.

The browser keeps the roof's shape for 30 days, the longest Google's [terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) allow. It is never saved to an account. Results describe a typical weather year, not this month's weather. Production requires a registered PVWatts key. Only development can fall back to the shared demo key.

## Bill photos

Production builds accept only digital PDFs. The production API refuses photo reads before it parses the body, even if a key is set. In a separately configured development build, photos and scanned PDFs go to Meta with response storage turned off and a strict output schema. The reader first decides whether the document is an SCE bill. Values that don't add up are dropped. Meta doesn't train on [API content](https://dev.meta.ai/docs/pricing-rate-limits#standard-mode). Check the [model list](https://dev.meta.ai/docs/models) each quarter.

What Meta does with them, read on December 17, 2026:

- Training: "Meta does not use your Content from Standard Services to train Meta Models" ([data commitments](https://dev.meta.ai/legal/commitments)). On the Model API, Muse Ember "runs in Standard mode only" ([models](https://dev.meta.ai/docs/models)).
- Retention: Meta keeps content "as needed" to provide the service, comply with law and review safety ([terms](https://dev.meta.ai/legal/terms-of-service), section 4.4). **UNVERIFIED:** no page gives a number of days. [Zero data retention](https://dev.meta.ai/help/policies-and-privacy/zero-data-retention) exists, but only after Meta approves a team's request. We haven't asked.
- Photos are sent inline, not through Meta's Files API, so nothing is left in a file store.

## Email and accounts

Email needs a sender on a [verified Resend domain](https://resend.com/docs/dashboard/domains/introduction). Create `BETTER_AUTH_SECRET` with `openssl rand -hex 32`, and set `BETTER_AUTH_URL` to the site's address. Production doesn't start without them, or without HTTPS.

Set `MONGODB_URI` in production. Its user needs to read, write, and create indexes.

## Errors

Every failure returns `ApiError` from `shared/contracts/error.ts`. Failure responses omit provider internals, server keys and private bill details. The public Maps key is necessarily visible in the website.

## SCE prices

`shared/rates/sce.ts` holds tariff prices with their effective date. SCE changed prices three times in 2026, so check for updates every quarter. `npm run check` warns when they get old. Use the tariff, not the sce.com page, which leaves out the Fixed Recovery Charge.
