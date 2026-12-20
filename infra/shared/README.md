# Shared VM safeguards and rollback

[Production nginx](solar-live.conf) serves Solar Explorer. Restore the [maintenance site](solar-https.conf) and test nginx before a graceful reload if the app is unhealthy.

[MongoDB](solar-mongo.service) runs separately with authentication, a private network namespace, a group-only socket, a 192 MiB cap and a 10% CPU quota. On an empty installation only, run the [initializer](init-database.mjs) as root from the installed release using `nsenter -t "$(systemctl show solar-mongo --property=MainPID --value)" -n /opt/solar-explorer/node24/bin/node /srv/solar-explorer/current/init-database.mjs`. Copy the initializer alongside node_modules first. Keep the owner credential root-only. Only the database-specific readWrite account goes into the application environment.

- The apex A record points to the existing WTWR external IPv4 address. The www CNAME points to the apex. Recheck the address before any VM stop or replacement.
- [Bootstrap](solar-bootstrap.conf) provides the HTTP challenge directory and rejects TLS until issuance. [HTTPS](solar-https.conf) redirects HTTP and www to `https://solarexplorer.top` and deliberately returns 503 there. Keep the ACME exception when replacing the maintenance location with the application.
- Certbot uses the separate `solarexplorer.top` certificate with `www.solarexplorer.top` and webroot `/var/www/solar-acme`. The host already has a renewal timer and an nginx reload hook. Test only this lineage with `sudo certbot renew --cert-name solarexplorer.top --dry-run`.
- Keep the enabled link named `zz-solar-explorer` so WTWR stays first. Test with `sudo nginx -t` before every graceful reload. Check both WTWR sites and their API paths before and after changes. For application rollback, restore the HTTPS maintenance block while DNS points here. Removing the block too early can send visitors to WTWR.

The active Terraform configuration reads the existing host and disk. It never installs this service. Do not apply the dedicated-host configuration or enable the project-wide billing cutoff.

## Release verification

[Delivery and recovery](../../docs/launch.md#3-https-proxy) cover the live hostname. On December 20, the deployed Maps build passed [production QA](../../docs/showcase/README.md#release-evidence). Both Solar services were active with zero automatic restarts at the final check. A Solar restart can briefly return HTTP 502. Check readiness before routing testers to the site.

## Resource isolation

The [Solar service](solar-explorer.service) starts its own Node 24 binary as a temporary unprivileged user. It binds to loopback port 3000. Keep WTWR on 3001 and retain its PM2 runtime. Do not install a global Node version, run the old startup script or change WTWR's scheduling policy.

- [systemd resource controls](https://man7.org/linux/man-pages/man5/systemd.resource-control.5.html) cap Solar at 10% of one CPU in 20 ms periods, including startup. CPU and I/O weights of 10 give preference to default-weight sibling services on supported controllers. The 0.15 CPU used for the other processes in the local test is a simulation constraint only. Do not cap WTWR.
- The service applies memory pressure at 128 MiB, caps the process group at 160 MiB, disables its swap and limits [Node old space](https://nodejs.org/docs/latest-v24.x/api/cli.html#--max-old-space-sizesize-in-mib) to 80 MiB. A positive OOM adjustment favors terminating Solar under memory pressure. Two starts per five minutes bound restart loops.
- The quota does not cover MongoDB, Nginx or disk traffic generated on Solar's behalf. CPU weights are relative to sibling groups. These controls cannot guarantee an unaffected website.

## Before enabling traffic

1. Confirm the dedicated HTTPS hostname, certificate, verified mail sender, production-only credentials, and a separate least-privilege MongoDB user for the Solar database. If isolation requires a shared MongoDB restart or policy change, stop. Never use the development environment file.
2. Verify current credit coverage, shared allowances and any billable integrations. Do not proceed with unbounded costs. Verify that the existing WTWR site and API are healthy. Record their latency, check free disk and memory, and verify that port 3000 is unused.
3. Build off-host. Stage a read-only release under /srv/solar-explorer/releases with a separate current symlink, production dependencies and both build directories. Keep the Node 24 executable at /opt/solar-explorer/node24/bin/node and production settings in root-only /etc/solar-explorer/server.env. Set PORT=3000 and NODE_ENV=production. Never include secrets in Terraform.
4. Validate the unit with systemd-analyze verify on the host and confirm cgroup v2 CPU, memory, swap and I/O controllers. Check actual limits with systemctl show after startup. Confirm the local health endpoint, login, database isolation and WTWR latency before routing traffic.
5. Use only a new Solar server block and a dedicated symlink at /etc/nginx/sites-enabled/zz-solar-explorer. Test nginx configuration before a graceful reload. Never replace WTWR's virtual host. Keep the prior release and record its exact path.

## Rollback

If WTWR slows down, requests fail, or Solar repeatedly restarts, stop Solar first. Run on the host only after a deployment, with administrator privileges.

```sh
sudo systemctl stop solar-explorer.service
sudo systemctl is-active nginx mongod
curl --fail --silent --show-error --output /dev/null http://127.0.0.1:3001/items
```

**Full removal only, after moving DNS away and waiting for caches to expire.** Leave the service disabled. If the dedicated link was installed, verify its target before unlinking. Only reload Nginx on a successful configuration check. A failed check leaves the running Nginx configuration in place. Restore the symlink and investigate before another reload.

```sh
sudo systemctl disable solar-explorer.service
link=/etc/nginx/sites-enabled/zz-solar-explorer
if [ -L "$link" ] && [ "$(readlink -f "$link")" = /etc/nginx/sites-available/solar-explorer ]; then
  sudo unlink "$link" && sudo nginx -t && sudo systemctl reload nginx
fi
```

**Later release:** if the previous release is compatible with the database and the incident is isolated to the new code, switch only the Solar symlink. Otherwise keep Solar stopped. Set PREVIOUS_RELEASE to the verified absolute path of the prior release.

```sh
(
  set -eu
  cd /srv/solar-explorer
  case "$(realpath -e "${PREVIOUS_RELEASE:?}")" in
    /srv/solar-explorer/releases/*) ;;
    *) exit 1 ;;
  esac
  test -L current
  test -f "$PREVIOUS_RELEASE/dist-server/server/index.js"
  sudo ln -s "$PREVIOUS_RELEASE" "rollback-$$"
  sudo mv -Tf "rollback-$$" current
  sudo systemctl start solar-explorer.service
  curl --retry 30 --retry-connrefused --retry-delay 2 --fail http://127.0.0.1:3000/api/health || {
    sudo systemctl stop solar-explorer.service
    exit 1
  }
)
```

In both cases verify WTWR through its original HTTPS hostname and its API, compare response times with the baseline and check the service journal. Do not restart PM2 or MongoDB, delete records, restore a shared database, run Terraform destroy or detach billing. A code rollback cannot reverse a data migration.

## Local rehearsal results

Two isolated Docker runs used a combined 958 MiB, no swap, 0.25 CPU, MongoDB 7 and Node 24. The first ran six cycles in 648 seconds. The second ran two cycles in 299 seconds. WTWR received four item requests per second. Solar clients targeted 10 requests per second normally and 40 during bursts. The checks included startup, guest report analysis, session status, the homepage, static assets, cooldown and 30 seconds after requesting shutdown.

| WTWR p95 in milliseconds                | Alone | Solar starting | Normal | Burst | After stop request |
| --------------------------------------- | ----: | -------------: | -----: | ----: | -----------------: |
| 20 ms scheduling period for both groups |  45.8 |           42.6 |   51.6 |  87.1 |               50.3 |
| 100 ms for WTWR group, 20 ms for Solar  |   8.5 |            8.5 |    6.7 |   9.0 |                7.0 |

All 3,786 WTWR and 12,559 Solar requests checked by the load driver passed. Both Solar processes exited with status 0 on SIGTERM. The second run still saw five WTWR burst requests above 100 ms, with a maximum of 543.5 ms. The WTWR group reached its simulated 702 MiB limit without an out-of-memory kill. Do not impose this test limit on the existing site.

The tests exercised Docker CPU and memory caps, process niceness and the Node heap setting. They did not exercise live systemd weights, production data, MongoDB 8, photo uploads, public TLS, or live symlink changes. The load driver, Nginx and MongoDB shared WTWR's test group. The fixed partition differs from VM scheduling. Repeat with representative data on a matching staging system before relying on isolation.
