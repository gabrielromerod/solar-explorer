# Launch guide

[Live site](https://solarexplorer.top) · [Health endpoint](https://solarexplorer.top/api/health) · [QA evidence](showcase/README.md#release-evidence) · [Rollback](../infra/shared/README.md#rollback)

The production site shares a VM with WTWR. Only Solar Explorer’s release directory, service settings and nginx hostname belong to this procedure. Keep the prior release available.

```mermaid
flowchart TD
  A["Proposed main commit"] --> B["Local checks in a clean archive"]
  B -->|Pass| C["Private main"]
  C --> D{"Hosted compute available?"}
  D -->|Yes| E["Manual workflow with exact approved SHA"]
  D -->|No| F["Local verification with exact approved SHA"]
  E --> G["Check artifact and checksum"]
  F --> G
  G --> H["Stage separate Solar release"]
  H --> I["Switch Solar symlink and restart Solar"]
  I --> J{"Solar and WTWR healthy?"}
  J -->|Yes| K["Run live smoke checks"]
  J -->|No| L["Stop Solar and restore prior release"]
```

## Local delivery gate

The included compute allowance was exhausted during this release. Leave the spending cap at zero. On a trusted checkout with Node 24, MongoDB, Gitleaks and Playwright Chromium installed, enable the [pre-push check](https://git-scm.com/docs/githooks#_pre_push) with `git config --local core.hooksPath .githooks` if there are no existing hooks. Pushes to main from this checkout test an archive of the proposed commit. Other clones and GitHub edits are outside this local gate.

After fetching main, set `REVIEWED_COMMIT` to the approved full SHA and run `APPROVED_SHA="$REVIEWED_COMMIT" bash scripts/verify-main.sh origin/main`. Only an exact match retains the tested package in `~/.solar-releases/<hash>`. Check the checksum before transferring it. Activation remains a separate administrative step on the shared host. Never install a runner on WTWR.

## GitHub Actions

**Live release.** DNS and TLS are configured for `https://solarexplorer.top`. Set the production `BETTER_AUTH_URL` to that origin, leaving development on localhost. The verified Resend sender is `Solar Explorer <signin@mail.solarexplorer.top>`. Resend delivered the HTML and text link. Two test months persisted across sign-out and a fresh login. Use the [shared host procedure](../infra/shared/README.md). Leave WTWR online. Neither workflow can deploy, apply Terraform or change billing.

1. After repository review, publish the approved branch to GitHub. No cloud keys or GitHub secrets are needed for checks or packaging.
2. For a private repository, verify the account's [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) and a spending limit that blocks paid usage before setting the Actions repository variable `FREE_ACTIONS_CONFIRMED=true`. Leave it unset if paid usage cannot be blocked. Skipped jobs give no test assurance. Standard public runners run automatically.
3. Run **CI** manually on main. Confirm the **verify** job actually ran and passed before requiring it in branch protection where available. Pull requests and main run Chromium. Manual and nightly runs at 09:17 UTC add Firefox and WebKit. Dependabot checks npm and Actions weekly.
4. For delivery, manually run CI on main with the exact reviewed 40-character commit in `approved_sha`. Only a matching successful build publishes the one-day archive. Verify its checksum and the run commit before staging it with temporary SSH access. Blank input runs tests only. Approved local releases read the restricted website key from the private repository via the authenticated GitHub CLI. Ordinary checks omit it. Keep `VITE_GOOGLE_MAPS_KEY` restricted to the production website and the Maps JavaScript and Places APIs. Without it the build supports the sample and manual fallback. Keep all server settings on the host.
5. To rehearse locally, run `npm ci`, `npm run check`, `npm test`, `npm run build`, `npm run test:e2e` and `bash scripts/package-release.sh` in a clean checkout. Verify with `shasum -a 256 -c solar.sha256`. Unpack into an empty directory and run `npm ci --omit=dev`. Never serve the archive itself.
6. Infrastructure pull requests run formatting, validation and [mock plans](https://developer.hashicorp.com/terraform/cli/commands/test). These check expected VM attributes and a changed disk. Only a separate authorized [live review](../infra/README.md) can confirm actual resources.

After database isolation, email delivery, cost controls and rollback have been verified, review deployment separately. A future automated rollout should use a protected environment, short-lived Google identity and IAP. No deployment identity is configured here.

## 1. Settings

systemd loads root-only `/etc/solar-explorer/server.env` for providers and the site origin, and `/etc/solar-explorer/database.env` for MongoDB and the auth secret. Never commit either file.

| Variable             | Needed                  | What it is                                                                                     |
| -------------------- | ----------------------- | ---------------------------------------------------------------------------------------------- |
| `NODE_ENV`           | Yes                     | `production`. Turns on rate limits per address, email sign-in, and the checks below            |
| `MONGODB_URI`        | Yes, or it won't start  | Connection string. The user needs to read, write, and create indexes on the app's database     |
| `MONGODB_DB`         | No                      | Database name. `solar_explorer` if empty                                                       |
| `BETTER_AUTH_URL`    | Yes, or it won't start  | The site's exact address, `https://solarexplorer.top`. Requests from other origins are refused |
| `BETTER_AUTH_SECRET` | Yes, or it won't start  | `openssl rand -hex 32`. Changing it signs everyone out and resets guest limits                 |
| `RESEND_API_KEY`     | Yes, or it won't start  | A Resend key that can only send                                                                |
| `MAIL_FROM`          | Yes, or it won't start  | A sender on a [verified domain](https://resend.com/docs/dashboard/domains/introduction)        |
| `PVWATTS_API_KEY`    | Yes, or it won't start  | From [NLR](https://developer.nlr.gov/signup/)                                                  |
| `GOOGLE_SERVER_KEY`  | For addresses and roofs | Geocoding and Solar. The older name `GOOGLE_SOLAR_API_KEY` still works                         |
| `META_API_KEY`       | Development only        | Ignored in production. Keep unset on the host                                                  |
| `META_MODEL`         | No                      | Replaces the default, `muse-ember-1.1`, without a new release                                  |
| `PORT`               | No                      | `3000` if empty                                                                                |
| `PAGES_FOLDER`       | No                      | Folder of the built website. `dist` if empty                                                   |

These settings are public and fixed at build time:

| Variable               | What it is                                                                                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_GOOGLE_MAPS_KEY` | The browser key for the map and address suggestions. Anyone can see it, so restrict it. Set it in `.env.local` or the shell, then build again after any change |
| `VITE_DIGITAL_ONLY`    | Production builds always accept one digital PDF. Set to `true` to preview that behavior during development.                                                    |

Use new keys and a new secret for production. Don't reuse the ones from development.

## 2. Google keys and quotas

Production uses two [restricted keys](https://developers.google.com/maps/api-security-best-practices) in one Google Cloud project. Both share billing-account allowances.

| Key     | Allow only these APIs                    | Allow only these callers                        |
| ------- | ---------------------------------------- | ----------------------------------------------- |
| Browser | Maps JavaScript API and Places API (New) | Websites: `https://solarexplorer.top/*`         |
| Server  | Geocoding API and Solar API              | IP addresses: the server's public IPv4 and IPv6 |

Repeat the [live quota checks](../infra/README.md#verified-project-limits) before deployment.

| API                                 | Daily quota                      | Google's free events a month |
| ----------------------------------- | -------------------------------- | ---------------------------- |
| Geocoding v4                        | 100                              | 10,000                       |
| Solar, Building Insights            | 300 in app only (5/min in Cloud) | 10,000                       |
| Maps JavaScript, map loads          | 300                              | 10,000                       |
| Places (New), Autocomplete requests | 300                              | 10,000                       |

- 300 a day is at most 9,300 a month, which stays inside the [free amounts](https://developers.google.com/maps/billing-and-pricing/pricing).
- The app reserves up to 100 address calls and 300 roof calls per Pacific day in `server/limits.ts`. Nothing in the app limits the browser key, so its quota matters most.
- Typing one address uses several Autocomplete requests. The number of completed addresses varies. After that, people can still type the whole address.
- Verify the application reservation on every Solar attempt including retries. Google limits this endpoint per minute. The daily app counter cannot cover other clients. Check usage across the billing account before increasing traffic.
- Keep the project-wide billing cutoff disabled on the shared VM. It would interrupt the existing site. See the [host review](../infra/README.md).

Check the restrictions: the browser key must fail from another website, and the server key must fail from your own computer.

**Decision on the Solar API terms (December 17, 2026).** Section 21.1 of the [Maps Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) lets an app use the Solar API "to determine the feasibility of installing energy systems for a particular address". The roof step feeds the upgrade analysis (more panels, a battery or both), so it fits. Section 21.2 allows caching Building Insights "for up to 30 consecutive calendar days". The decision was made by the product owner and is not a launch blocker. The release brief refers to §§20.1 and 20.2. Those sections now cover Routes. Use §§21.1 and 21.2 for Solar.

- Google data (the panel estimate and the roof's slope and direction) is used only for the production estimate and the upgrade recommendations. Never for area statistics, resale or exports.
- The roof step presents itself as part of that evaluation, not as an inventory: "Let’s check your roof so we can tell you if more panels or a battery make sense."
- Building Insights data is kept for at most 30 days (the browser draft drops it after 30 days) and panel outlines are never stored. The count the person confirms is their own data and may be saved with the home.

The page numbers these sections 21.1 and 21.2 as of its December 16, 2026 version.

### Privacy and spending checks

- Confirm delivery to the privacy address in the terms before activating this release. Check the effective date, enabled providers and actual backup retention whenever the policy changes.
- The server reserves at most 90 Resend attempts per UTC day across processes sharing its database. Failed sends count. Check [Resend usage](https://resend.com/pricing) across the account before launch.
- Revoke any exposed temporary key at its issuer after identifying the exact key. Never disable a shared project or a key based on its display name alone.
- The production server refuses paid photo reads before JSON parsing. Keep the Solar-only proxy request limit at 1 MiB. Digital PDFs are parsed locally.
- Check [Google quotas](https://developers.google.com/maps/billing-and-pricing/pricing) across the billing account. Project limits alone cannot guarantee a zero balance.

## 3. HTTPS proxy

The [live nginx site](../infra/shared/solar-live.conf) redirects HTTP and www to the apex. The certificate covers both names. Only [hashed assets](../infra/solar-assets.conf) bypass Node. Express sets a fresh CSP nonce for HTML and caches the build template until restart. Keep the ACME challenge path and prevent sign-in tokens from entering logs.

Use the [shared runbook](../infra/shared/README.md) for systemd units, limits, certificate renewal and rollback. The production database runs separately from WTWR. Never run the dedicated-host bootstrap or project-wide billing shutdown on this machine.

## 4. MongoDB backups

**Production recovery remains unverified.** Confirm an approved encrypted backup destination, capacity and retention before scheduling exports. Use [mongodump](https://www.mongodb.com/docs/database-tools/mongodump/) with a protected configuration for the Solar socket and database only. Keep archives outside the web root. Protect emails, addresses and bill fields as private data.

Rehearse the [restore](#restore-rehearsal) on an isolated server before a migration. Compare counts and rebuild indexes. Never restore over a live database during a rehearsal. Check the legacy migration separately. It writes old roof photographs to local backups that account deletion cannot remove.

## 5. Launch day

1. Verify the approved SHA, archive checksum, restricted keys and current quotas. Record WTWR site and API health, available memory, disk and the current Solar symlink target.
2. Stage both build directories with package metadata and matching production dependencies in a new release. Keep credentials outside the archive. Test the new configuration and preserve rollback access.
3. Switch only the Solar symlink and restart `solar-explorer.service`. Wait for loopback and public health to return 200. A temporary 502 during startup is possible. If readiness fails or WTWR degrades, follow [rollback](#7-rolling-back).
4. Check the illustrated sample on desktop and mobile. Reject three other-utility PDFs, accept a digital SCE PDF, verify the address and move the roof map. Check detection, manual correction, production and report tabs.
5. Use synthetic account data for sign-in and persistence. Check HTML and plain text, then sign out, request a new link and reopen two months. Never save a test count to a real account.
6. Recheck WTWR, inspect Solar memory and restart counts, remove staging files and revoke temporary access. Record outcomes without logging bill fields, addresses or tokens.

## 6. SCE prices on January 1

SCE changed its prices three times in 2026, and a new year is a common date for it. No notice for January 2027 had been published when this was written. `npm run check` only warns after 120 days, so it won't catch this. Do it by hand on January 1, 2027, again whenever SCE announces a change, and every quarter.

1. Open SCE's [tariff books](https://www.sce.com/regulatory/regulatory-information/tariff-books/rates-pricing-choices). Use the tariff sheets. The price pages on sce.com leave out the Fixed Recovery Charge.
2. Compare each value in `shared/rates/sce.ts`:

   | Value                           | Where to look                                                                                                  |
   | ------------------------------- | -------------------------------------------------------------------------------------------------------------- |
   | `timePrices`                    | Schedules TOU-D-4-9PM, TOU-D-5-8PM, and TOU-D-PRIME: delivery, generation, and surcharges. Check the hours too |
   | `tieredPrices`                  | Schedule D                                                                                                     |
   | `fixedPrices`                   | Baseline credit and the daily base services charge                                                             |
   | `nonbypassable`                 | Schedule NEM-ST and Preliminary Statement H                                                                    |
   | `exportCredits`                 | The Solar Billing Plan page. New average prices and bonus each year                                            |
   | `yearlySurplus`                 | Net surplus compensation. Changes every month                                                                  |
   | `priceForecast`, `priceHistory` | The CPUC's yearly report and EIA-861, when a new one is published                                              |

3. Update the value, its `effectiveDate`, and its `checkedDate`. If nothing changed, update only `checkedDate`.
4. Run `npm test`. Tests that use an exact price will fail. Work out the new expected numbers by hand instead of copying what the app prints.
5. Release it like any other change. The header, the footer's date, and the opening percentage update by themselves.

Until it's done, the header shows old prices. Bills that print their own prices are still explained with those.

At the same time, check Meta's [model list](https://dev.meta.ai/docs/models) for `muse-ember-1.1`. Meta publishes no retirement dates that we could find. To switch, set `META_MODEL` and read a made-up photo bill before trusting it.

## 7. Rolling back

Follow the [shared host rollback steps](../infra/shared/README.md#rollback). Stop Solar first if WTWR is affected. Restore a compatible prior release or the maintenance site. A code switch cannot reverse a data migration.

A missing Maps key requires a new client build. If Google is unavailable, use manual address and panel entry. Without coordinates the app cannot model personalized solar output. Production requires PVWatts and email settings at startup. Rotate exposed credentials at their provider and replace the affected settings. Rotating the auth secret invalidates sessions.

## Billing recovery

Review the [verified limits](../infra/README.md#verified-project-limits), project usage and billing-account totals. Restrict the affected Solar integration if necessary. Keep WTWR billing attached. No automated project-wide shutdown is deployed.

### Restore rehearsal

Use an isolated empty MongoDB instance and a trusted archive. Keep the URI in a protected environment variable. Never point this command at the running application.

```sh
mongorestore --uri="${RESTORE_URI:?}" --gzip --archive=backup.gz \
  --nsFrom='solar_explorer.*' --nsTo='solar_restore.*' --noIndexRestore
```

This [restore](https://www.mongodb.com/docs/database-tools/mongorestore/) was verified locally with synthetic data. Compare counts and sample records. Rebuild and verify indexes before any recovery cutover. Cloud retrieval and production recovery remain **UNVERIFIED**.
