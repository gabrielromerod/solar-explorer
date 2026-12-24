# How Solar Explorer builds a report

[User flow](../design/user-flows.md) · [Provider configuration](api-integration.md) · [Contracts](contracts.md) · [Release procedure](../launch.md)

## What crosses the network

```mermaid
flowchart TD
  PDF["Digital SCE PDF"] -->|Local text extraction| UI["React and PDF.js"]
  UI -->|Suggestions and imagery| Maps["Google Places and Maps"]
  UI -->|Structured fields over HTTPS| N["nginx · Solar hostname"]
  N --> API["Express on loopback · Zod validation"]
  API -->|Address and roof position| G["Geocoding and Solar"]
  API -->|Location and orientation| PV["PVWatts V8"]
  API --> Rules["SCE prices and insight rules"]
  API --> Auth["Better Auth"]
  Auth -->|Email link| Email["Resend"]
  API --> DB[("Solar MongoDB")]
  Auth --> DB
```

The [browser reader](../../src/bill/read.ts) extracts text locally. [Analysis](../../server/analysis.ts) receives structured fields, including the service address when present. The original file stays on the device. The server validates the request before it claims a guest bill. A guest record holds a keyed fingerprint, an ID and an expiry. Signed-in homes can keep bill fields and answers.

The public build accepts digital PDFs only. The optional development photo pipeline is documented [separately](api-integration.md#bill-photos). The illustrated Riverside sample uses stored production data. Choosing a personal roof in sample mode calls the normal location services but keeps sample usage out of account history.

## How the roof estimate works

```mermaid
sequenceDiagram
    actor Owner
    participant App as Browser
    participant API as Solar Explorer
    participant Google as Google Maps Platform
    participant PV as PVWatts
    Owner->>App: Confirm service address
    App->>API: Request building location
    API->>Google: Geocode address
    Google-->>API: Candidate location
    API-->>App: Center and address
    App->>Google: Load satellite map
    Owner->>App: Center roof and select This is my roof
    App->>API: Submit selected point
    API->>Google: Building Insights and detected arrays
    Google-->>API: Building bounds and available geometry
    alt Matching building with detected arrays
        API-->>App: Outlines, estimated count and roof planes
    else No reliable match or coverage
        API-->>App: Ask for manual count
    end
    opt Location available and production needed
        App->>API: Request normalized production
        API->>PV: Fetch missing roof plane estimates
        PV-->>API: Hourly AC output
        API-->>App: Monthly totals and typical hourly profiles
    end
    Owner->>App: Confirm or correct count
    App->>App: Scale by capacity and compare options
```

**What Google detects.** [GoogleClient](../../server/clients/GoogleClient.ts) checks whether the selected point falls inside the returned building bounds. For detected arrays it subtracts holes from the outline area, divides by the [assumed 1.96 m² per panel](../../shared/rates/assumptions.ts) and rounds. The visible number is an estimate. Shadows, image age and different panel sizes can affect it. Owners can type a count instead.

**What PVWatts predicts.** A 20-panel example at 400 W per panel represents 8 kW. The app requests output per 1 kW, weights up to four [roof planes](../../server/clients/roofPlanes.ts) and scales by system size. [PVWatts processing](../../server/clients/PvwattsClient.ts) turns an hourly weather year into 12 monthly totals and 24 average hours per month. These profiles cannot identify the actual hour a particular appliance ran.

**What the bill measures.** Imports and exports cross the utility meter. For a matching period, estimated production minus exports helps estimate how much solar energy stayed at home. Compare the value of using that electricity with the export credit forgone. The report uses the applicable program, tariff and season. [Assumptions and rate sources](../../shared/rates/) explain the inputs.

Keep Google-derived roof data for at most 30 days. Never persist array outlines. Only a confirmed count belongs in permanent home history. See [Google data handling](../launch.md#2-google-keys-and-quotas).

## Which limit applies

| Event                                                     | Limit                                        | Recovery                                                         |
| --------------------------------------------------------- | -------------------------------------------- | ---------------------------------------------------------------- |
| Unsupported, unreadable, locked or oversized digital file | No guest start consumed                      | Choose another original SCE PDF immediately                      |
| Same bill in the same guest session                       | Repeat analysis allowed                      | Continue the existing draft                                      |
| Different bill as a guest                                 | One distinct bill                            | Sign in and add the next month                                   |
| New guest analyses on a shared IP                         | Five per minute                              | Wait for the next minute. The API returns the remaining seconds  |
| Sample starts                                             | Five per IP per minute, separate counter     | Wait for reset or choose a personal bill                         |
| Address lookups                                           | Five per guest, 20 per account per day       | Type the full address and continue without a map if lookup fails |
| Roof checks                                               | Three per guest, 10 per account per day      | Enter the count manually                                         |
| Production requests                                       | 20 per guest per day, 60 per account per day | Continue with available bill information                         |

[Guest identity](../../server/guest.ts) and [provider counters](../../server/limits.ts) serve different purposes. Guest address and roof allowances span the guest lifetime. Guest provider calls also share a daily IP limit of five guest allowances. Daily windows use California time. The one-minute reset applies to new guest analyses only. [Google quotas](../launch.md#2-google-keys-and-quotas) can independently limit service.

## Saving and reopening a home

```mermaid
flowchart TD
  A["Personal report"] --> B["Save this home"]
  B --> C["Request email link"]
  C --> D{"Valid unused link?"}
  D -->|Expired or used| C
  D -->|Yes| E["Signed-in session"]
  E --> F["Your homes"]
  F --> G["Open home and monthly history"]
  G -->|Add another month| H["Choose a digital bill"]
  H --> F
  S["Sample report"] -->|Exit sample| R["Restore personal draft"]
```

Open the link in the requesting browser within five minutes so the draft is available. [Better Auth configuration](../../server/account.ts) hashes the token. [The email template](../../server/signInEmail.ts) sends the same destination in text and HTML. Never include live links, private addresses or personal bills in issues or screenshots.
