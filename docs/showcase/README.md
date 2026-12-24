# Solar Explorer walkthrough

[Open Solar Explorer](https://solarexplorer.top) · [Watch the captioned demo](solar-explorer.mp4) · [See the mobile report](phone.png)

![Live upload page with an SCE PDF picker and a separate sample option](start.png)

## Reproduce the demo

1. Choose **Try a sample bill**. The [anonymized PDF](../../samples/sce-sample-bill.pdf) is available for comparison.
2. Select **Use this sample roof**. The illustration represents 20 panels in Riverside.
3. Set four weekly dryer loads between 4 and 9 pm. Answer **No** to the EV and home battery questions.
4. Open **See my summary**. Compare the evening share of grid purchases with the estimated savings from doing laundry outside those hours.

| What to look for         | What it means                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------ |
| [Today](today.png)       | Moving those loads could save an estimated $5–$7 per month in this example.                      |
| [Bill](bill.png)         | 29% of grid purchases occurred between 4 and 9 pm. This percentage excludes solar used directly. |
| [Solar](solar.png)       | Modeled production helps explain the electricity the house used before it reached the meter.     |
| [Upgrades](upgrades.png) | Compare longer-term options against changes that require no equipment.                           |

**Try your own roof** by choosing **Check your own roof** on the sample roof screen. The address changes the roof model. The example electricity usage stays separate. For a personal report, exit the sample and upload a digital SCE PDF.

## Release evidence

The December 20, 2026 production check used the [Maps and guest retry release](https://github.com/gabrielromerod/solar-explorer/commit/6e92facf7548). No personal files or satellite images are included here.

| Check               | Observed result                                                                                                                                          |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Upload recovery     | Three other-utility PDFs triggered no analysis requests. A real SCE PDF then succeeded in the same browser.                                              |
| Location and solar  | Address lookup, satellite map, array detection, manual correction and PVWatts completed. All four report views opened. The test made no account changes. |
| Account persistence | In a separate test, Resend delivered sign-in links. Two synthetic bill months reopened after sign-out and fresh sign-in.                                 |
| Service isolation   | WTWR web and API probes returned 200 before, during and after the Solar restart. Solar briefly returned 502 during startup and recovered.                |
| Local verification  | 141 application tests, two infrastructure tests and 42 Chromium checks passed. The packaged archive passed its checksum check.                           |

The test verifies the workflow. It does not independently verify a physical panel count, actual generation, future savings or peak traffic capacity. Hosted Actions had exhausted the included compute allowance during release. See [local verification and delivery](../launch.md#local-delivery-gate).

[Architecture diagrams](../architecture/system.md) · [User journey](../design/user-flows.md) · [Project board](https://github.com/users/gabrielromerod/projects/5) · [LinkedIn draft](linkedin.md)
