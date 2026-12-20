# Solar Explorer host review

**[Solar Explorer](https://solarexplorer.top) is live on the shared VM.** See the [shared service and rollback procedure](shared/README.md). The active [Terraform data sources](https://developer.hashicorp.com/terraform/language/data-sources) inspect the existing VM and six services. No managed resources, startup script, billing cutoff or deployment identity are active. The plan adds $0 in infrastructure. Existing [IPv4](https://cloud.google.com/vpc/network-pricing#ipaddress) and traffic charges continue independently.

Set `TF_VAR_project_id`, `TF_VAR_instance_name` and `TF_VAR_zone` in your local shell. The quota check uses the same project ID. The offline Terraform tests supply their own fictional values.

From this folder with Google Cloud CLI and [Terraform credentials](https://cloud.google.com/docs/terraform/authentication), run:

```sh
python3 check-quotas.py
terraform init -backend=false
terraform validate
terraform plan -input=false -detailed-exitcode
```

Expect [exit code 0](https://developer.hashicorp.com/terraform/cli/commands/plan#detailed-exitcode). Investigate any other result. Do not apply or save state. Instance metadata can include private values.

## Shared host assessment

On December 17, 2026 the existing Iowa e2-micro ran Ubuntu 24.04, Nginx on 80 and 443, a PM2-managed Node workload on loopback 3001 and MongoDB 8 on loopback 27017. The shell used Node 18. The VM had 414 MiB available out of 958 MiB, no swap and 3.3 GiB free on the root filesystem. Seven-day mean CPU utilization was 11.85%. The highest hourly mean was 17.81%. This does not establish peak memory headroom.

Do not run the dedicated-host bootstrap on this VM. It would compete with Nginx and rewrite the database configuration. The project-wide shutdown function would also stop the existing site. [Google budgets cannot guarantee a hard spending limit](https://cloud.google.com/billing/docs/how-to/disable-billing-with-notifications).

Solar uses its own Node 24 runtime, restricted service user, loopback port 3000 and nginx hostname. A separate authenticated MongoDB service uses a private network namespace and Unix socket. WTWR retains its existing services. Test peak memory, backup growth, rollback and both sites on a local replica before increasing traffic. A second always-on VM would exceed the [shared free compute allowance](https://cloud.google.com/free/docs/free-cloud-features).

## Verified project limits

[Global SKU prices](https://developers.google.com/maps/billing-and-pricing/pricing). Allowances are shared across the billing account. These targets assume other projects leave each allowance available.

| SKU                         | Free events/month |      Limit/day |       31 days |
| --------------------------- | ----------------: | -------------: | ------------: |
| Dynamic Maps                |            10,000 |            300 |         9,300 |
| Autocomplete Requests       |            10,000 |            300 |         9,300 |
| Geocoding v4                |            10,000 |            100 |         3,100 |
| Solar API Building Insights |            10,000 | 300 (app only) | 9,300 via app |

The read-only check verifies [Service Usage metrics](https://cloud.google.com/service-usage/docs/reference/rest/v1beta1/services.consumerQuotaMetrics/list). Building Insights has only a five-per-minute project limit. The server reserves each attempt in MongoDB, including retries. Other callers could bypass this daily cap. The production server key is restricted to the VM IP and the Geocoding and Solar APIs. Review total monthly usage including development and any other projects on the billing account.

## Other spending

[Meta pricing](https://dev.meta.ai/docs/pricing-rate-limits) charges $0.07 per million uncached input tokens and $0.35 per million output tokens for Muse Ember 1.1. The existing server reserves each attempt including retries, up to 300/day. At 9,300 attempts, using the full [1,048,576-token context](https://dev.meta.ai/docs/muse-ember) as an input bound plus 16,000 output tokens each gives a conservative ceiling of $734.71/month. Actual bills are typically much smaller than that token bound. Omit META_API_KEY to disable paid photo reads. Google credits do not cover Meta.
