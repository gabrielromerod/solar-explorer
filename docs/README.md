# Solar Explorer documentation

[Open the live app](https://solarexplorer.top) · [Watch the demo](showcase/solar-explorer.mp4) · [Set up locally](../README.md#run-it-locally)

| I want to…                             | Start here                                                        | Then read                                                                               |
| -------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Try the product without sharing a bill | [Sample walkthrough and QA](showcase/README.md)                   | [Sample PDF](../samples/sce-sample-bill.pdf)                                            |
| Understand the product scope           | [Requirements](product/requirements.md)                           | [Homeowner stories](product/user-stories.md)                                            |
| Review a screen                        | [User flow](design/user-flows.md)                                 | [Design guide](design.md) and [visual system](../DESIGN.md)                             |
| Trace a report value                   | [Architecture and diagrams](architecture/system.md)               | [Rate sources](../shared/rates/) and [rules](../shared/insights/)                       |
| Add an integration                     | [Provider setup](architecture/api-integration.md)                 | [Zod contracts](architecture/contracts.md)                                              |
| Diagnose a blocked upload              | [Limits and recovery](architecture/system.md#which-limit-applies) | [Provider quotas](launch.md#2-google-keys-and-quotas)                                   |
| Ship a reviewed change                 | [Release guide](launch.md)                                        | [Infrastructure](../infra/README.md) and [rollback](../infra/shared/README.md#rollback) |

The [original plan](plan.md) preserves decisions and proposed features. The live walkthrough and runbook describe the current deployment. The [LinkedIn copy](showcase/linkedin.md) is a draft.
