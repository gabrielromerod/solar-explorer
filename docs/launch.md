# Launch guide

How to put Solar Explorer online, keep it safe, and undo a bad release. Replace `example.com` with the real address.

The app is one Node.js process and one MongoDB database on one server. Express listens only on `127.0.0.1`, so nothing reaches it without the HTTPS proxy.

**Not tried yet:** the MongoDB, Caddy, and systemd commands below follow the official docs, but weren't run. The tools aren't installed on the development computer. Rehearse them on the server before launch.

## Local delivery gate

GitHub blocked the first hosted job for billing. Leave the spending cap at zero. On a trusted checkout with Node 24, MongoDB, Gitleaks and Playwright Chromium installed, enable the [pre-push check](https://git-scm.com/docs/githooks#_pre_push) with `git config --local core.hooksPath .githooks` if there are no existing hooks. Pushes to main from this checkout test an archive of the proposed commit. Other clones and GitHub edits are outside this local gate.

For an approved release, run `APPROVED_SHA=<reviewed-full-hash> bash scripts/verify-main.sh origin/main`. Only an exact match retains the tested package in `~/.solar-releases/<hash>`. Check the checksum before transferring it. Activation remains a separate administrative step on the shared host. Never install a runner on WTWR.

## GitHub Actions

**Live release.** DNS and TLS are configured for `https://solarexplorer.top`. Set the production `BETTER_AUTH_URL` to that origin, leaving development on localhost. The verified Resend sender is `Solar Explorer <signin@mail.solarexplorer.top>`. Resend delivered the HTML and text link. Two test months persisted across sign-out and a fresh login. The [shared host procedure](../infra/shared/README.md) takes priority over the dedicated Caddy instructions below. Leave WTWR online. Neither workflow can deploy, apply Terraform or change billing.

1. After repository review, publish the approved branch to GitHub. No cloud keys or GitHub secrets are needed for checks or packaging.
2. For a private repository, verify the account's [Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions) and a spending limit that blocks paid usage before setting the Actions repository variable `FREE_ACTIONS_CONFIRMED=true`. Leave it unset if paid usage cannot be blocked. Skipped jobs give no test assurance. Standard public runners run automatically.
3. Run **CI** manually on main. Confirm the **verify** job actually ran and passed before requiring it in branch protection where available. Pull requests and main run Chromium. Manual and nightly runs at 09:17 UTC add Firefox and WebKit. Dependabot checks npm and Actions weekly.
4. For delivery, manually run CI on main with the exact reviewed 40-character commit in `approved_sha`. Only a matching successful build publishes the one-day archive. Verify its checksum and the run commit before staging it with temporary SSH access. Blank input runs tests only. Approved local releases read the restricted website key from the private repository via the authenticated GitHub CLI. Ordinary checks omit it. Keep `VITE_GOOGLE_MAPS_KEY` restricted to the production website and the Maps JavaScript and Places APIs. Without it the build supports the sample and manual fallback. Keep all server settings on the host.
5. To rehearse locally, run `npm ci`, `npm run check`, `npm test`, `node --test infra/shutdown.test.mjs`, `npm run build`, `npm run test:e2e` and `bash scripts/package-release.sh` in a clean checkout. Verify with `shasum -a 256 -c solar.sha256`. Unpack into an empty directory and run `npm ci --omit=dev`. Never serve the archive itself.
6. Infrastructure pull requests run formatting, validation and [mock plans](https://developer.hashicorp.com/terraform/cli/commands/test). These check expected VM attributes and a changed disk. Only a separate authorized [live review](../infra/README.md) can confirm actual resources.

After database isolation, email delivery, cost controls and rollback have been verified, review deployment separately. A future automated rollout should use a protected environment, short-lived Google identity and IAP. No deployment identity is configured here.

## 1. Settings

Server settings go in `/etc/solar-explorer/server.env`, readable only by the app's user (`chmod 600`). Never commit them.

| Variable             | Needed                  | What it is                                                                                 |
| -------------------- | ----------------------- | ------------------------------------------------------------------------------------------ |
| `NODE_ENV`           | Yes                     | `production`. Turns on rate limits per address, email sign-in, and the checks below        |
| `MONGODB_URI`        | Yes, or it won't start  | Connection string. The user needs to read, write, and create indexes on the app's database |
| `MONGODB_DB`         | No                      | Database name. `solar_explorer` if empty                                                   |
| `BETTER_AUTH_URL`    | Yes, or it won't start  | The site's exact address, `https://example.com`. Requests from other origins are refused   |
| `BETTER_AUTH_SECRET` | Yes, or it won't start  | `openssl rand -hex 32`. Changing it signs everyone out and resets guest limits             |
| `RESEND_API_KEY`     | Yes, or it won't start  | A Resend key that can only send                                                            |
| `MAIL_FROM`          | Yes, or it won't start  | A sender on a [verified domain](https://resend.com/docs/dashboard/domains/introduction)    |
| `PVWATTS_API_KEY`    | Yes, or it won't start  | From [NLR](https://developer.nlr.gov/signup/)                                              |
| `GOOGLE_SERVER_KEY`  | For addresses and roofs | Geocoding and Solar. The older name `GOOGLE_SOLAR_API_KEY` still works                     |
| `META_API_KEY`       | For photos              | Reads photos and scans. PDF bills work without it                                          |
| `META_MODEL`         | No                      | Replaces the default, `muse-ember-1.1`, without a new release                              |
| `PORT`               | No                      | `3000` if empty                                                                            |
| `PAGES_FOLDER`       | No                      | Folder of the built website. `dist` if empty                                               |

One setting is used by `npm run build` instead, and ends up in the public website:

| Variable               | What it is                                                                                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_GOOGLE_MAPS_KEY` | The browser key for the map and address suggestions. Anyone can see it, so restrict it. Set it in `.env.local` or the shell, then build again after any change |

Use new keys and a new secret for production. Don't reuse the ones from development.

## 2. Google keys and quotas

Production uses separate browser and server keys in one Google Cloud project. Keep [separate restricted keys](https://developers.google.com/maps/api-security-best-practices) for browser and server traffic. Both share billing-account allowances.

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
- The app also stops at 300 a day for the server key (`server/limits.ts`). Nothing in the app limits the browser key, so its quota matters most.
- Typing one address uses several Autocomplete requests. 300 covers roughly 50 addresses a day. After that, people can still type the whole address.
- Block deployment if any daily quota cannot be enforced. A per-minute limit does not guarantee a daily cap.
- Keep the project-wide billing cutoff disabled on the shared VM. It would interrupt the existing site. See the [host review](../infra/README.md).

Check the restrictions: the browser key must fail from another website, and the server key must fail from your own computer.

**Decision on the Solar API terms (December 17, 2026).** Section 21.1 of the [Maps Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) lets an app use the Solar API "to determine the feasibility of installing energy systems for a particular address". The roof step feeds the upgrade analysis (more panels, a battery or both), so it fits. Section 21.2 allows caching Building Insights "for up to 30 consecutive calendar days". The decision was made by the product owner and is not a launch blocker. The release brief refers to §§20.1 and 20.2. Those sections now cover Routes. Use §§21.1 and 21.2 for Solar.

- Google data (the panel estimate and the roof's slope and direction) is used only for the production estimate and the upgrade recommendations. Never for area statistics, resale or exports.
- The roof step presents itself as part of that evaluation, not as an inventory: "Let’s check your roof so we can tell you if more panels or a battery make sense."
- Building Insights data is kept for at most 30 days (the browser draft drops it after 30 days) and panel outlines are never stored. The count the person confirms is their own data and may be saved with the home.

The page numbers these sections 21.1 and 21.2 as of its December 16, 2026 version.

## 3. HTTPS proxy

For the existing WTWR host use the [isolated service and rollback runbook](../infra/shared/README.md). Do not install the dedicated-host service below on that VM.

Build on a separate machine with `npm run build`. Ship both `dist/` and `dist-server/` from the same build, plus package metadata and production dependencies. Restart the application after switching releases. Production caches the HTML template in memory and issues a fresh nonce per response.

For a host already using Nginx, leave the existing website and its Node runtime alone. The [asset location](../infra/solar-assets.conf) belongs only inside a separate Solar Explorer server block with its own hostname. Use the standard MIME type mappings, including JavaScript for `.mjs`, and preserve the site's TLS security headers in that location. Only hashed assets may bypass Node. Proxy all other requests to the isolated Node 24 process on loopback port 3000, replacing forwarded client addresses. Recheck capacity before each release.

### Dedicated host

[Caddy](https://caddyserver.com/docs/automatic-https) gets and renews the certificate by itself. Point the domain's A and AAAA records at the server, open ports 80 and 443, and keep 3000 closed.

```caddyfile
example.com {
	encode zstd gzip
	header Strict-Transport-Security "max-age=31536000"
	request_body {
		max_size 28MB
	}
	reverse_proxy 127.0.0.1:3000
}
```

- The app accepts photos up to 27 MB a request, so the limit must not be lower.
- Reading a photo can take 90 seconds. Don't add a shorter timeout.
- Caddy [replaces `X-Forwarded-For`](https://caddyserver.com/docs/caddyfile/directives/reverse_proxy#defaults) from visitors. The app trusts that header only from this computer and uses it for limits per address.
- Adding a CDN in front changes what that header contains. Set Caddy's `trusted_proxies` first, or every visitor shares one limit.
- The app sends its own security headers. Don't add a second Content Security Policy.

Run the app with systemd, in `/etc/systemd/system/solar-explorer.service`:

```ini
[Unit]
After=network-online.target

[Service]
User=solar
WorkingDirectory=/srv/solar-explorer/current
EnvironmentFile=/etc/solar-explorer/server.env
ExecStart=/usr/bin/node dist-server/server/index.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

## 4. MongoDB backups

If the database is on Atlas, turn on Cloud Backup and rehearse a restore there. Otherwise use [`mongodump`](https://www.mongodb.com/docs/database-tools/mongodump/).

Put the connection string, without a database name, in `/etc/solar-explorer/backup.yaml` as `uri: mongodb://…` with `chmod 600`. This keeps the password out of the process list.

**Every night**, with cron or a systemd timer:

```sh
mongodump --config=/etc/solar-explorer/backup.yaml --db=solar_explorer \
  --gzip --archive=/var/backups/solar-explorer/$(date +%F).gz
```

Then copy the file, encrypted, to a different provider or account. Keep 14 days. The files hold emails, addresses, and bills, so protect them like the database.

**Every month, and before launch**, prove that a backup works by restoring it under another name:

```sh
mongorestore --config=/etc/solar-explorer/backup.yaml --gzip \
  --archive=/var/backups/solar-explorer/2027-01-05.gz \
  --nsFrom='solar_explorer.*' --nsTo='solar_explorer_check.*'
```

Compare the number of documents in `user` and `homes` with the live database, then drop `solar_explorer_check`.

**To recover**, stop the app and run the same command with `--drop` and without `--nsFrom` and `--nsTo`. This replaces today's data with the backup's.

A backup can bring back an account that somebody deleted. After a restore, delete again any account removed since that night. Deleted data also stays in old backups for up to 14 days, and the Terms page doesn't say so yet.

## 5. Launch day

1. Run `npm ci`, `npm run check`, `npm test`, `npm run test:e2e`, and `npm run build` on the commit you'll release. Tag it, such as `release-2026-12-20`.
2. Put it in its own folder, `/srv/solar-explorer/releases/<tag>`, and point the `current` link at it.
3. Make a backup. Only then, if there are homes from the first version, run `npm run move:homes`. It copies the homes and keeps the old profiles, but it saves old roof photos to `backups/` and removes them from the database.
4. Start the app. `https://example.com/api/health` should answer `{"status":"ok"}`.
5. On a phone, add a PDF and a photo, confirm a roof, sign in by email, save the home, and open it again from another browser.
6. Check that the sign-in email doesn't land in spam.
7. Watch the log for a day: `journalctl -u solar-explorer -f`. It names a failed provider and its status, and never contains a bill.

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

**One provider fails.** Remove its key from `server.env` and restart. The rest keeps working:

| Without             | What people see                                          |
| ------------------- | -------------------------------------------------------- |
| `META_API_KEY`      | Photos are refused with a suggestion to use the PDF      |
| `GOOGLE_SERVER_KEY` | They type the address and panel count. No solar estimate |

**A bad release.**

1. Point `current` at the previous release folder and run `systemctl restart solar-explorer`. The folder already has its own `dist` and `node_modules`, so nothing is built.
2. Check `/api/health`, then open one saved home.
3. Leave the database alone unless the release damaged data. If it did, stop the app and recover from section 4. Changes since that backup are lost.

Keep the last three release folders. Before releasing a change to what is stored in `homes`, make a backup, and make sure the previous version can read the new form.

**The first release has nothing to go back to.** The version on `main` before it stores homes differently and can't read new ones. Show a maintenance page instead by replacing the `reverse_proxy` line:

```caddyfile
respond "Solar Explorer is being repaired. Please come back soon." 503
```

**A leaked key.** Create a new one, put it in place, restart, then delete the old one. A new browser key also needs a new build. For `BETTER_AUTH_SECRET`, everyone has to sign in again.

## Billing recovery

The [proposed infrastructure](../infra/README.md) has no live budget handler yet. A billing disconnect can stop every service in the project, including Maps. If it fires, identify the charge, stop its source, verify remaining credits and quotas, and inspect pending budget messages before restoring service. A continued overrun can disconnect billing again.

With the owner's approval, follow [Google's billing instructions](https://cloud.google.com/billing/docs/how-to/modify-project) to link the intended active billing account to the project. Check that the VM still owns its IP, start stopped services, verify the last backup, and test sign-in and reports. Export the project's itemized billing report after 48 hours and check both usage and credits.

### Restore rehearsal

Use an isolated empty MongoDB instance and a trusted archive. Keep the URI in a protected environment variable. Never point this command at the running application.

```sh
mongorestore --uri="${RESTORE_URI:?}" --gzip --archive=backup.gz \
  --nsFrom='solar_explorer.*' --nsTo='solar_restore.*' --noIndexRestore
```

This [restore](https://www.mongodb.com/docs/database-tools/mongorestore/) was verified locally with synthetic data. Compare counts and sample records. Rebuild and verify indexes before any recovery cutover. Cloud retrieval and production recovery remain **UNVERIFIED**.
