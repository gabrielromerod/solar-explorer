# Solar Explorer: audit and definitive plan

**Status, December 16, 2026:** approved with changes. The changes are included below. Product answers are recorded in section 3.

## 1. Executive summary

1. Today the app reads a bill, asks for a goal, then repeats the bill. The plan replaces that with one path that explains the bill and adapts to the home.
2. A guest goes from upload to summary in at most six screens, counting both. Today it takes ten.
3. The wrong roof gets selected because the address lookup returns a point on the street and two map providers disagree. One Google map and a building-level address fix both.
4. Google outlines panel areas but gives no count. The app estimates the number and the user confirms it.
5. Advice comes from 27 fixed rules. Each number shows its source, and savings under $5 a month are grouped.
6. Upgrades compare cash, loan and lease over 10, 15 and 20 years, for homes with and without solar. In the example, a battery loses money on NEM 2 and extra panels pay off. Under SCE's Solar Billing Plan it is the reverse.
7. Only SCE bills are accepted. The server, not the browser, enforces one analysis per guest.
8. One date is fixed: OpenAI shuts down the model the app uses for photos on January 14, 2027.

## 2. Audit findings

### How this was tested

- Guest and signed-in walkthroughs ran in Chromium against a separate instance with a temporary database, local sign-in and OpenAI disabled. One guest walkthrough used the running development server, where the Google browser key is accepted.
- The main guest flow ran at 375, 768 and 1280 px, in light mode at all three and in dark mode at 375 and 1280 px. Other paths ran at one width each.
- Test documents were synthetic: an SCE NEM bill, an SCE bill without solar (PDF and photo), an SDG&E bill and an apartment lease. Test addresses were public buildings.
- `npm test` passes 43 of 43. Formatting, lint and type checks pass. The Chromium browser suite passes 19, fails 2 and skips 1.

- After the walkthrough, the product owner allowed one real SCE bill to be read. It had NEM, a yearly settlement and community generation. It was used only to check wording and parser output. No personal details from it appear here.

**Not tested:** email delivery, OpenAI extraction, a home where Google detects panels, Firefox, Safari, and screen readers. Keyboard checks covered focus order on the home and pin screens only.

### The product owner's reports

| Report                                                      | Verdict                       | Evidence                                                                                                                                                                                                                                              |
| ----------------------------------------------------------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dull, generic interface with poorly chosen colors and fonts | Confirmed, with one exception | Impact headlines over system text (`src/styles/tokens.css:13,20`). Burnt orange is used for links, buttons, usage bars and production bars, so color carries no meaning. Contrast is not the problem: axe found no violations on the screens checked. |
| Overlapping or misplaced buttons, unwanted wrapping         | Partly confirmed              | No overlapping controls or sideways scrolling were measured at any tested width. Spacing and alignment defects are real. See U2 to U4.                                                                                                                |
| Map and roof selection disagree with Google Maps            | Confirmed                     | See F1 and F2.                                                                                                                                                                                                                                        |
| Steps go back and forth and contradict each other           | Confirmed                     | See F3 to F8.                                                                                                                                                                                                                                         |
| React misuse, no clean state, no cleanup, hardcoded values  | Mostly confirmed              | State and hardcoding are confirmed (C1, C2, C5). Cleanup is better than reported: maps, object URLs, PDF tasks and most requests are released. Gaps are in C4.                                                                                        |
| API calls repeat the same code                              | Confirmed                     | See C3.                                                                                                                                                                                                                                               |
| Charts are missing or unreadable                            | Confirmed                     | See U5.                                                                                                                                                                                                                                               |
| The app repeats bill data                                   | Confirmed                     | See F9.                                                                                                                                                                                                                                               |

### Flow

| ID  | Severity | Finding and evidence                                                                                                                                                                                                                                                | Impact                                                     | Proposed fix                                                           |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| F1  | Blocker  | The Census geocoder returns a point along the street, not the building (`server/solar.ts:95-118`). Google Solar answered "different roof" for 3 of 3 geocoded addresses. At 375 and 1280 px, the pin for a Murrieta address sits in an intersection.                | The wrong roof is selected                                 | Google Places address with its own location, confirmed on a Google map |
| F2  | Blocker  | The pin is placed on Esri tiles (`src/imagery.ts:2`, `src/HomePin.tsx:36`) and shown later on Google imagery (`src/GoogleRoofViewer.tsx:64`). Detection runs only on the report, after the roof was "confirmed", and only when signed in (`server/index.ts:61-63`). | The user confirms a roof, then is told it is the wrong one | One Google map, with detection during onboarding for guests too        |
| F3  | Blocker  | An SDG&E bill produces a full report. `readUtilityStatement` accepts any utility (`src/readBill.ts:98-113`).                                                                                                                                                        | Advice for rates that don't apply                          | Verify SCE first and show the "SCE only" message                       |
| F4  | High     | The app asks "What do you want to do?" before showing anything from the bill (`src/App.tsx:758-796`). The same list returns after the report (`src/App.tsx:742-757`).                                                                                               | Users must know the answer before they learn anything      | Remove goals. One adaptive path                                        |
| F5  | High     | Choosing "Check my roof for solar" and then "I have no panels" opens "Count your solar panels" (1280 px). `finishBills` ignores the panel answer (`src/App.tsx:249-253`).                                                                                           | A direct contradiction                                     | Skip the roof step when there are no panels                            |
| F6  | High     | "Explore other goals" moves the progress bar from step 3 back to step 2 (`src/App.tsx:189-204`).                                                                                                                                                                    | It looks like progress was lost                            | Progress only moves forward. Edits open from the summary               |
| F7  | High     | Browser Back from the report goes to the appliance question, then to the empty upload page. `go('report')` clears the intake (`src/App.tsx:69-74`) and each earlier route redirects (`src/App.tsx:569-574`).                                                        | Answers are lost                                           | Keep a draft, and make every step safe to revisit                      |
| F8  | High     | A reload on the report returns to the home page. Browser storage is empty after a full guest analysis.                                                                                                                                                              | No returning guest, no Continue                            | Versioned guest draft in browser storage                               |
| F9  | High     | The report shows the amount due, kWh bought and sent, and rates. `advice()` returns one sentence without dollars (`src/insights.ts:33-77`).                                                                                                                         | No insight beyond the bill                                 | Rule engine covering the eight advice families                         |
| F10 | High     | No code detects the NEM version, judges a battery, explains a rising bill, projects costs or shows a day cycle.                                                                                                                                                     | Core promises are missing                                  | New rules and charts                                                   |
| F11 | Medium   | The panel screen offers five ways to answer: Google Maps link or embed, own photo, Esri capture, OpenAI count, typed number (`src/HomePanels.tsx:31-97`).                                                                                                           | Three sources can disagree                                 | Google outline, estimated count, one editable number                   |
| F12 | Medium   | A home without solar reads "You bought 812 kWh more than you sent back" (375 px, `src/ActualReport.tsx:153-159`). The same report says "Add your prices below" beside SCE's published prices.                                                                       | Confusing copy                                             | Separate copy for homes without solar                                  |
| F13 | Medium   | Only one appliance is asked about, and its hours never change a number.                                                                                                                                                                                             | A question with no payoff                                  | Ask only what a rule uses                                              |
| F14 | Medium   | Address suggestions are nationwide. "100 Main St" returned five Alabama addresses (`server/solar.ts:186-192`). The Temecula and Murrieta city halls could not be matched.                                                                                           | Slow, failed address entry                                 | Google autocomplete limited to SCE territory                           |
| F15 | High     | On a yearly settlement bill, the parser stores the total owed as the month's cost (`src/parseBill.ts`). On the real bill, that total also included a billing adjustment and a second billing period.                                                                | One month looks far more expensive than it was             | Read current charges, adjustments and past balances as separate values |
| F16 | Medium   | The parser reads the prices on a community provider's page but never says that a second company supplies the power.                                                                                                                                                 | The user can't tell who charges for what                   | Detect the supply page and explain the two companies                   |

### Interface

| ID  | Severity | Finding and evidence                                                                                                                                                               | Impact                             | Proposed fix                                       |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------- |
| U1  | High     | Color has no meaning. Bought energy, production, links and buttons share one orange.                                                                                               | Charts can't be read at a glance   | Separate tokens for producing, cheap and expensive |
| U2  | Medium   | Stacked buttons touch with 0 px between them: "Save EV plan" and "Could rooftop solar cover my charging?" (375 and 1280 px), and "Save solar estimate" and "Edit settings".        | Looks broken, easy to mis-tap      | One button-group component with fixed gaps         |
| U3  | Medium   | On the panel screen, "I have no panels" and "I'm not sure" hang at the left below a centered form. They are answers, styled as footnotes.                                          | The most common answer is hidden   | Equal choices for yes, no and not sure             |
| U4  | Medium   | At 1280 px, forms float in a mostly empty page, and the report map fills half the width beside a blank column. Headlines have a forced line break (`src/App.tsx:699-703`).         | Looks unfinished                   | A shared page layout                               |
| U5  | High     | The charts are a donut, two bars and twelve bars labeled J F M A M J, with no axis or values until a table is opened (`src/SolarPlan.tsx:499-527`). There is no time-of-day chart. | The key idea, time, is never shown | Chart set built around the day cycle               |
| U6  | Medium   | The EV page has about 30 controls and is 2,300 px tall on a phone.                                                                                                                 | Too much for a casual user         | Three short questions in the flow                  |
| U7  | Low      | "Your energy details" is the headline on nine different steps.                                                                                                                     | No sense of place                  | The question is the headline                       |

### Code

| ID  | Severity | Finding and evidence                                                                                                                                                                                                                                                                                | Impact                                  | Proposed fix                                                      |
| --- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------- |
| C1  | High     | `App.tsx` has 1,265 lines, 28 `useState` calls, every route and all navigation. State survives only because each route renders the same component. `SolarPlan` has 14 state values and `RoofPhoto` has 12.                                                                                          | Every change risks the flow             | One reducer for the draft, one component per screen               |
| C2  | Medium   | State drives navigation through effects: reading starts in an effect (`src/App.tsx:308-319`) and a second effect navigates when two flags are true (`:321-324`). Detection and hourly loading use zero-delay timers before fetching (`src/RoofDetection.tsx:80`, `src/SolarChargingReport.tsx:36`). | Hard to follow, prone to races          | Start requests from events or a query library                     |
| C3  | Medium   | 12 client files call `fetch` directly, each with its own headers, error text and parsing. Five provider calls in `server/solar.ts` and `server/googleSolar.ts` repeat the same timeout pattern. Currency formatting is written five times.                                                          | Fixes must be repeated                  | One `ApiClient`, one client per provider, shared formatters       |
| C4  | Medium   | No cancellation on sign-in (`src/Account.tsx:73,96`), profile save and sign-out (`src/session.ts:25,46`) or file inspection (`src/App.tsx:428`). Page canvases are not released after reading (`src/readBill.ts:34,127`). The profile is fetched on every window focus.                             | Wasted work and memory on phones        | Abort signals everywhere, release canvases                        |
| C5  | High     | The 4–9 pm window is fixed in the calculations (`src/charging.ts:86-87`, `src/solarCharging.ts:50-55`), though the app accepts TOU-D-5-8PM. Published rates, season months, 400 W panels, 14% losses and charger power are spread over at least seven files.                                        | Wrong results on other SCE plans        | One dated rate table and one assumptions table, each with sources |
| C6  | High     | Opening `/ev` shows a monthly cost from sample prices of 48¢ and 24¢ (`src/charging.ts:27`). They are not SCE prices.                                                                                                                                                                               | Invented numbers look real              | Never compute from sample prices                                  |
| C7  | Medium   | Peak use is read only for TOU-D-4-9PM (`src/parseBill.ts:182`), and summer and winter rows are added together (`:124-131`).                                                                                                                                                                         | Missing or mixed peak share             | Keep periods by season, and use the rate table                    |
| C8  | High     | Errors have five shapes: `solarFailure`, `profileFailure`, `roofDetectionFailure`, `extractionFailure` and bare status codes. There is no error middleware. Invalid JSON returned an HTML page with a stack trace and local file paths outside production mode.                                     | Inconsistent messages, leaked internals | One error contract and one middleware                             |
| C9  | Low      | `/api/solar/location` and its contract have no client. `src/` holds 46 flat modules and six stylesheets over 2,400 lines.                                                                                                                                                                           | Slow to learn                           | Remove dead code, group by feature                                |
| C10 | Medium   | Two browser tests fail. One looks for "Use my own photo", which no longer exists (`e2e/flows.spec.mjs:416`). The other expects no map when a browser key is built in (`:654`).                                                                                                                      | The suite can't protect a rewrite       | Replace with tests of the new flow                                |
| C11 | Blocker  | Photo reading defaults to `gpt-4.1-mini` (`server/extraction.ts`). OpenAI removes it on January 14, 2027 and names `gpt-6-luna` as the replacement.                                                                                                                                                 | Photo reading stops working             | Change the model before that date (task T01)                      |
| C12 | Medium   | Published rates in `src/timeOfUse.ts:65-84` follow sce.com, which leaves out the Fixed Recovery Charge of 1.1¢ per kWh.                                                                                                                                                                             | Prices are slightly low                 | Use the tariff prices, with an effective date                     |

### Security and cost

| ID  | Severity | Finding and evidence                                                                                                                                              | Impact                                     | Proposed fix                                                              |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------- |
| S1  | Blocker  | The one-bill limit only checks how many files are selected at once (`src/App.tsx:481-482`). Two bills in a row were analyzed as a guest.                          | No abuse protection                        | Server-side guest allowance                                               |
| S2  | High     | Every Express rate limit is inside the production check and kept in memory (`server/index.ts:27-56`).                                                             | Limits reset on restart and aren't shared  | Shared store in MongoDB                                                   |
| S3  | High     | Anyone can post images to `/api/bill/scan`. It starts a Tesseract process for up to 25 seconds, with no origin check (`server/scan.ts`).                          | Easy to exhaust the server                 | Remove local OCR. Photos go to one AI provider behind the guest allowance |
| S4  | High     | "Remove saved data" clears the profile but leaves roof photos in `roof_reviews` (`src/Account.tsx:241-251`, `server/database.ts:81-102`).                         | Private photos stay after deletion         | Stop storing photos, delete the collection, add account deletion          |
| S5  | High     | The Esri pin map opens inside the Google detection panel (`src/RoofDetection.tsx:178-190`). Google's terms bar using its content "with or near a non-Google Map". | Terms of service risk                      | Google map only                                                           |
| S6  | Medium   | Production responses set no Content Security Policy (`server/index.ts:29-36`).                                                                                    | Weaker protection against injected scripts | Add a policy that allows only Google Maps                                 |
| S7  | Medium   | Without a PVWatts key, the server silently uses the public demo key (`server/solar.ts:140`).                                                                      | Estimates fail under light use             | Require the key in production                                             |

### Docs compared with the code

| ID  | Severity | Finding                                                                                                                                                                             |
| --- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | High     | `docs/product/requirements.md` and `user-stories.md` describe a ZIP and system-size calculator. They don't mention bills, TOU, NEM or advice.                                       |
| D2  | High     | `README.md` and `docs/design/user-flows.md` describe goals and separate entry points that the product no longer wants.                                                              |
| D3  | Medium   | `docs/design/user-flows.md` says counting existing panels needs a source other than Google Solar. The code already requests Google's detected arrays (`server/googleSolar.ts:114`). |
| D4  | Medium   | `docs/architecture/api-integration.md` says roof photographs are not stored. A later section of the same file says they are.                                                        |
| D5  | Medium   | Penpot appears in `DESIGN.md`, `docs/design.md`, `docs/design/design-system.md` and `docs/design/wireframes/README.md`, plus a binary file in `docs/design/prototype/`.             |
| D6  | Low      | `docs/architecture/contracts.md` links to `api-integration.md#example-mapping`, which doesn't exist.                                                                                |
| D7  | Low      | The privacy text in `src/App.tsx:641-657` lists five recipients and omits Zippopotam.us and Resend.                                                                                 |

## 3. Questions and answers

### Answered by the product owner

| Question                                                    | Answer                                                                                    | Decision                                                                                                        |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| How do we word the panel count, since Google returns areas? | Estimate and confirm                                                                      | "We found about N panels. Is that right?" The user can correct N then or later.                                 |
| Do Google's Solar terms cover panels people already own?    | Yes. The app recommends panels and batteries, so it serves design and installation        | Use Google Solar as planned. This is the owner's reading of the terms, not a legal review. No launch condition. |
| Keep "Start without a bill"?                                | Only the bill, if typing the numbers would cost accuracy. It would                        | A bill is required. No manual entry and no sample analysis.                                                     |
| What uses up a guest's one bill?                            | One successful analysis                                                                   | Rejected or unreadable files don't count. "Start over" doesn't give another.                                    |
| What if a value can't be read?                              | PDFs: extract everything from the text. Photos: use an AI provider, accepted in the terms | Local reading for PDFs, OpenAI for photos. No form. A missing value hides only the advice that needs it.        |
| Support community power customers?                          | Yes                                                                                       | Use the prices printed on the bill and explain the second company.                                              |
| Which look?                                                 | C, High-visibility                                                                        | See section 5.3.                                                                                                |
| When does a saving get its own recommendation?              | $5 a month or more                                                                        | Smaller savings share one line.                                                                                 |
| When do upgrades pay off?                                   | Compare cash, finance and lease over 10, 15 and 20 years                                  | A three-by-three comparison, with costs the user can replace with a real quote.                                 |
| How far do we project the bill?                             | 3 years, to 2029                                                                          | Use the CPUC forecast only.                                                                                     |

### Decided here, as engineering or sensible defaults

| Topic                         | Decision                                                                      | Reason                                                                                                            |
| ----------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| AI provider                   | OpenAI, `gpt-6-luna`, behind one class                                        | The code already uses OpenAI. The model accepts images and structured output. Changing provider touches one file. |
| Photo consent                 | Terms cover it, and a one-line notice sits beside the photo button            | People should know before the photo leaves their phone.                                                           |
| Scanned PDF without text      | Treated as a photo                                                            | Same reader, same notice.                                                                                         |
| Bill files                    | Never stored                                                                  | Only the values needed for advice are kept, and only with an account.                                             |
| Address outside SCE territory | Warn and offer the bill's address. An SCE bill is stronger proof than the map | Utility boundaries are approximate.                                                                               |
| Tiered, CARE and older plans  | Accepted. Advice uses the prices printed on the bill                          | It is still an SCE bill. Time-of-use advice stays hidden on tiered plans.                                         |
| Sign-in                       | Keep Better Auth                                                              | The team behind Auth.js now recommends Better Auth for new projects.                                              |
| Several bills from one home   | 24 per home, 5 homes per account                                              | Enough for two years of history, with a limit on abuse.                                                           |

### Contradictions resolved

| Contradiction                      | Resolution                                               |
| ---------------------------------- | -------------------------------------------------------- |
| Four journeys or one onboarding    | One. `/ev`, `/solar`, `/outage` and `/grid` are removed. |
| Three panel counts                 | One number: Google's estimate, confirmed by the user.    |
| Five address and imagery providers | Google only.                                             |
| Product docs describe a calculator | Rewritten in section 10.                                 |
| Design docs built around Penpot    | Rewritten in section 10. Penpot files are deleted.       |

## 4. Definitive user flow

```mermaid
flowchart TD
  A["/ Add your SCE bill"] --> B{"What file is it?"}
  B -->|PDF with text| C["Read on the device"]
  B -->|Photo or scan| D["Read by the AI provider"]
  C --> E{"SCE electricity bill?"}
  D --> E
  E -->|Not a bill or unreadable| A
  E -->|Other utility| F["SCE only message"]
  F --> A
  E -->|Yes| G{"Guest allowance left?"}
  G -->|No| H["Create an account"]
  H --> I
  G -->|Yes| I["/start/address Is this your address?"]
  I --> J{"Solar on the bill?"}
  J -->|Yes| L["/start/roof This is my roof"]
  J -->|No| K{"Do you have solar panels?"}
  K -->|Yes or not sure| L
  K -->|No| P
  L --> M{"Panels found?"}
  M -->|Yes| N["We found about N panels"]
  M -->|No| O["Enter a count or say no panels"]
  N --> Q{"NEM version known from the bill?"}
  O -->|Has panels| Q
  O -->|No panels| P
  Q -->|Yes| P["/start/habits EV and evening use"]
  Q -->|No| R["/start/solar When was it approved?"]
  R --> P
  P --> S["/summary"]
  S --> T{"Signed in?"}
  T -->|Guest| U["Offer an account"]
  T -->|Account| V["/homes dashboard"]
  V -->|Update or add a bill| A
```

1. **Add your bill (`/`).** The user picks a PDF or photo. The page says the first bill is free, the file is not stored, and photos are read by OpenAI. Guests add one bill. Accounts can add several for the same home. Captured: the values read from the bill.
2. **Reading, on the same page.** The button becomes a progress line with **Cancel**.
   - Another utility: "We currently support Southern California Edison only. More utilities are coming soon."
   - Not a bill, or unreadable: say which, and suggest the PDF from sce.com. This uses no allowance.
   - Allowance used: "Create a free account to add more bills."
3. **Is this your address? (`/start/address`).** The bill's address is filled in with **Yes, continue** and **Use a different address**. If none was found, the Google address field is already open. Captured: address and building location.
4. **Do you have solar panels?** Shown on the address screen, only if the bill has no solar charges. **No** skips to step 7.
5. **This is my roof (`/start/roof`).** A Google satellite map is centered on the building. The user drags the map if needed and selects **This is my roof**. A short animation outlines the panels, then "We found about 18 panels. Is that right?" with minus and plus buttons. If nothing is found, the user enters a count or selects **No panels**. Captured: roof location and panel count.
6. **When was your solar approved? (`/start/solar`).** Shown only if the bill doesn't reveal the NEM version.
   - Choices: before July 2017 (NEM 1), July 2017 to April 14, 2023 (NEM 2), after April 14, 2023, not sure.
   - After April 14, 2023 asks "Did your installer apply before April 15, 2023?" Yes means NEM 2, because the rule follows the application date. No means the Solar Billing Plan.
   - **Not sure** asks "Did you move in before the panels were installed?", then "How long have you lived here?"
   - Still unknown: use NEM 2 and say so on every result it affects.
7. **What runs in the evening? (`/start/habits`).** One screen. Air conditioning from 4 to 9 pm, dryer loads and dishwasher runs a week in those hours, and an EV: **Yes**, **Planning to** or **No**. Yes and planning ask for weekly miles and usual charging time. Solar homes are asked whether they have a battery.
8. **Summary (`/summary`).** Four views: **Today**, **Your bill**, **Solar** and **Upgrades**. Solar is hidden for homes without panels.
9. **Account offer.** Guests see **Save this home** after the summary. Signing in moves the browser's draft into the account.
10. **Dashboard (`/homes`).** Signed-in visits start here: each home, its latest insight, its bill history and **Add this month's bill**.

**Returning guest.** `/` shows "Your last analysis is still here" with **Continue**, **Start over** and **Save this home**. Start over clears the draft after a confirmation and explains that a new bill needs an account.

**Going back without losing data**

- Every answer is saved to the draft when it changes. Browser Back, a reload and a closed tab all restore it.
- Progress counts only the steps this home needs and never moves backward after a forward step.
- Editing an answer from the summary opens that one step with **Save and return**. It doesn't replay later steps.
- A step opened without the data it needs redirects to the first incomplete step, never to an empty page.
- If a changed answer affects another, such as switching to **No panels**, the app removes the dependent results and says so.

## 5. Screens, charts and look

### 5.1 Screens

| Route                    | Purpose                         | Main components                                     | Data in → out                  | States                                                               | Insight beyond the bill                                                                 |
| ------------------------ | ------------------------------- | --------------------------------------------------- | ------------------------------ | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `/`                      | Add a bill or continue          | `BillPicker`, `ReturningGuest`                      | file → `BillReading`           | Reading, rejected file, SCE only, allowance used, reader unavailable | "From 4 to 9 pm, SCE charges up to 76% more on summer weekdays."                        |
| `/start/address`         | Confirm the home                | `AddressField`                                      | `BillReading` → `HomeLocation` | Finding, not found, outside SCE area                                 | How much electricity the area gets at a lower price each day                            |
| `/start/roof`            | Find the roof and panels        | `RoofMap`, `PanelCount`                             | `RoofRequest` → `RoofResult`   | Map loading, detecting, none found, no coverage, quota reached       | What that many panels could make in a month                                             |
| `/start/solar`           | Work out the NEM version        | `SolarDate`                                         | answer → `SolarProgram`        | Unknown, NEM 2 assumed                                               | What that version means for each kWh sent to SCE                                        |
| `/start/habits`          | Learn evening use and EV plans  | `EveningUse`, `EvQuestions`                         | answers → `HomeAnswers`        | Nothing runs in the evening                                          | What one dryer load costs at 5 pm and at 3 pm                                           |
| `/summary` (Today)       | What to do now                  | `DayCycle`, `ActionList`                            | `AnalysisRequest` → `Analysis` | Calculating, production unavailable, estimated                       | When to run things, and what each change saves                                          |
| `/summary/bill`          | Why the bill is what it is      | `BillChange`, `CreditValue`, `RateOutlook`          | `Analysis`                     | One bill only, settlement bill                                       | What changed: use, timing or price                                                      |
| `/summary/solar`         | Is the system doing its job?    | `ProductionCompare`, `PanelCount`                   | `Analysis`, `Production`       | PVWatts unavailable, estimate too low                                | How much solar the home used before SCE saw it                                          |
| `/summary/upgrades`      | Is a battery or solar worth it? | `UpgradeCompare`, `CostInputs`                      | `Analysis`                     | Missing yearly use, quote entered                                    | Result by payment type at 10, 15 and 20 years                                           |
| `/homes`                 | Account dashboard               | `HomeList`, `BillHistory`                           | → `HomeList`                   | No homes, loading, failed                                            | What changed since the last bill                                                        |
| `/homes/:id`             | Open a saved home               | Summary components, `BillHistoryChart`, `OwnPrices` | → `SavedHome`                  | Not found, changed in another tab, one bill only, missing months     | How use, cost and peak share move together, and whether the price or the habits changed |
| `/sign-in`, `/signed-in` | Email link                      | `SignIn`                                            | email → session                | Link sent, expired, wrong browser                                    | None. This is a utility screen.                                                         |
| `/account`               | Email, sign out, delete account | `AccountSettings`                                   | session                        | Deleting, failed                                                     | None. This is a utility screen.                                                         |
| `/terms`                 | Terms and privacy               | Static text                                         | None                           | None                                                                 | Names every service that receives data, including OpenAI                                |

Every result shows **How we got this**: the inputs, the formula and the source. Estimated values carry the word "Estimated" beside the number, not only a color.

### 5.2 Charts

Charts are plain SVG with `d3-scale` and `d3-shape`. Each has a text summary and a table with the same numbers.

| Chart                                                                                                                                                                                                            | Question it answers                                        | Data                                                                                                                                                                                                 | Empty or estimated state                                                                                                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Day cycle.** Solar curve above a 24-hour price strip, with a time slider and markers for sunrise and sunset. It opens at the current date and time in California. The date, season and weekday can be changed. | What is happening right now, and when should I run things? | PVWatts typical day for the month, bill prices or the rate table, SCE hours. Sunrise and sunset come from the NOAA solar equations, using the home's location and the selected date, in Pacific time | Always labeled "Modeled. Your bill gives totals, not hours." Sunrise and sunset are calculated times, not modeled energy. Choosing a season selects June 21 or December 21. Without panels, only the price strip and the sun times show |
| **What changed.** Three bars: use, timing, price.                                                                                                                                                                | Why did my bill go up?                                     | Two saved bills                                                                                                                                                                                      | With one bill, shows peak share of kWh beside peak share of cost                                                                                                                                                                        |
| **Where your solar went.** One bar split into used at home and sent to SCE.                                                                                                                                      | Why does my bill show less solar than I make?              | PVWatts month, bill exports                                                                                                                                                                          | If exports exceed the estimate, no split is drawn and the app asks to check the panel count                                                                                                                                             |
| **Value of one kWh.** Two bars: what you pay and what you're credited, for noon and evening.                                                                                                                     | Is exporting worth it?                                     | NEM version, prices                                                                                                                                                                                  | Says "Assuming NEM 2" if unknown                                                                                                                                                                                                        |
| **Bill outlook.** Four points, 2026 to 2029.                                                                                                                                                                     | What will I pay if nothing changes?                        | CPUC forecast applied to this home's use                                                                                                                                                             | Labeled "Estimated". Dashed after 2026                                                                                                                                                                                                  |
| **Bill history.** Accounts only. Three small charts on one shared month axis: kWh bought, energy cost, and peak share of kWh.                                                                                    | Is my home getting better or worse?                        | Every saved bill of the home, using `monthCost`, not the total owed                                                                                                                                  | A month without a bill is an empty slot marked "No bill". Lines never cross a gap. A missing value leaves a gap in that chart only. One bill shows a point and asks for another                                                         |
| **Your prices over time.** One line for each period: peak, mid, off-peak and super off-peak.                                                                                                                     | Did SCE raise my price, or did I change when I use power?  | `price(period)` from each saved bill. The SCE average appears as one line of text below                                                                                                              | Needs two bills. Summer and winter prices are separate lines that don't connect. Gaps stay gaps. With one bill, only the SCE average shows                                                                                              |
| **Pays off?** Cash, loan and lease by 10, 15 and 20 years. Solar homes compare adding panels, a battery or both. Homes without solar compare panels with panels and a battery.                                   | Will I come out ahead?                                     | Upgrade formulas in section 6.3                                                                                                                                                                      | Each result is a range. A lease shows the highest payment that still saves money                                                                                                                                                        |

### 5.3 Visual directions

Three directions were sketched with the same content. The product owner chose **C**.

|                             | A. Breaker panel                                      | B. Shelf tag                               | **C. High-visibility (chosen)**                                  |
| --------------------------- | ----------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------- |
| Idea                        | An electrical panel: labels, switches, outlined boxes | Hardware-store price tags for every saving | Safety colors and heavy lettering from a job site                |
| Type                        | Barlow Semi Condensed and Barlow                      | Zilla Slab and Public Sans                 | Archivo, semi-condensed and heavy for headings, regular for text |
| Page, card, ink             | `#E6EAEC`, `#FFFFFF`, `#1C282E` (12.46:1)             | `#FFFFFF`, `#EEF3F0`, `#17332A` (13.61:1)  | `#F4F7F7`, `#FFFFFF`, `#0E3A3D` (11.53:1)                        |
| Button                      | Near-black, 6 px corners, full width                  | Pine green `#1E5B45`, 4 px corners         | Dark teal `#0E3A3D`, fully rounded, full width on phones         |
| White on button             | 15.08:1                                               | 7.96:1                                     | 12.42:1                                                          |
| Producing, cheap, expensive | `#B98200`, `#2B6CB0`, `#B3261E`                       | `#AD7F00`, `#2C69B5`, `#A92B34`            | `#B58100`, `#2D6BB8`, `#B0282A`                                  |
| Cards                       | White with a 2 px dark outline                        | Pale green tag with a punched hole         | None. Sections are split by a 2 px rule                          |

**Tokens for C**

| Token       | Light     | Dark      | Use and contrast                                                   |
| ----------- | --------- | --------- | ------------------------------------------------------------------ |
| `page`      | `#F4F7F7` | `#0B2426` | Background                                                         |
| `card`      | `#FFFFFF` | `#133437` | Fields, dialogs                                                    |
| `ink`       | `#0E3A3D` | `#EAF3F2` | Text. 11.53:1 light, 14.37:1 dark                                  |
| `muted`     | `#43605F` | `#A9C0BF` | Notes. 6.34:1 light, 8.48:1 dark                                   |
| `brand`     | `#F6BC35` | `#F6BC35` | Header block in light, buttons in dark. Teal text on it is 7.19:1  |
| `action`    | `#0E3A3D` | `#F6BC35` | Buttons. 12.42:1 light with white text, 7.19:1 dark with teal text |
| `producing` | `#B58100` | `#C08F10` | Solar marks only, at least 3:1. Never text                         |
| `cheap`     | `#2D6BB8` | `#4C8EDC` | Cheaper hours. White label 5.38:1 in light                         |
| `expensive` | `#B0282A` | `#D4493F` | Peak hours. White label 6.60:1 in light                            |
| `error`     | `#B0282A` | `#F09A90` | Error text with a message. 6.12:1 light, 7.52:1 dark               |

The three chart colors pass a color-vision check in both themes. Each also has a text label. In dark mode, labels on colored bars use `page` as the text color and must be checked during the build (task T24).

Rules for C: the marigold block appears once per screen, at the top. Headings are sentence case. Buttons in a group are 12 px apart. Text columns stop at 68 characters. On wide screens, the day cycle and the action list sit side by side. Motion is limited to the panel outline, and it is skipped when the user prefers reduced motion.

**Key screen: summary with day cycle.** The numbers are examples.

```html
<!doctype html>
<html lang="en">
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width" />
  <title>Summary sketch</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
    }
    body {
      max-width: 390px;
      margin: auto;
      background: #f4f7f7;
      color: #0e3a3d;
      font:
        16px/1.5 Archivo,
        sans-serif;
    }
    header {
      background: #f6bc35;
      padding: 20px 20px 26px;
    }
    h1,
    h2,
    .now {
      font-weight: 800;
      font-stretch: 88%;
      line-height: 1.1;
      text-wrap: balance;
    }
    h1 {
      font-size: 37px;
      margin: 16px 0 12px;
    }
    main {
      padding: 20px;
    }
    .now {
      font-size: 24px;
    }
    .note {
      font-size: 14px;
      color: #43605f;
    }
    .job {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 18px 0;
      border-bottom: 2px solid;
    }
    .job b {
      font-size: 26px;
      white-space: nowrap;
    }
    button {
      width: 100%;
      min-height: 48px;
      margin-top: 22px;
      border: 0;
      border-radius: 99px;
      background: #0e3a3d;
      color: #fff;
      font:
        700 17px Archivo,
        sans-serif;
    }
  </style>
  <header>
    <strong>Solar Explorer</strong>
    <h1>You used less and paid more. Here’s why.</h1>
    <p>
      Using 35 fewer kWh saved you about $14. Using more of it between 4 and 9
      pm cost you about $24.
    </p>
  </header>
  <main>
    <p class="now">5 pm: you pay the most, and your panels are fading.</p>
    <svg
      viewBox="0 0 360 178"
      role="img"
      aria-label="Solar peaks near noon. The price rises from 34 to 60 cents between 4 and 9 pm."
    >
      <polygon
        points="93,128 122,95 151,48 180,25 209,39 238,79 267,119 282,128"
        fill="#B58100"
        opacity=".3"
      />
      <rect x="6" y="134" width="230" height="22" fill="#2D6BB8" />
      <rect x="238" y="134" width="70" height="22" fill="#B0282A" />
      <rect x="310" y="134" width="44" height="22" fill="#2D6BB8" />
      <line
        x1="260"
        x2="260"
        y1="18"
        y2="158"
        stroke="#0E3A3D"
        stroke-width="2.5"
      />
      <g font-size="12" font-weight="700" fill="#fff">
        <text x="90" y="149">34¢ per kWh</text>
        <text x="264" y="149">60¢</text>
      </g>
      <g font-size="12" fill="#43605F">
        <text x="6" y="173">12 am</text>
        <text x="165" y="173">12 pm</text>
        <text x="224" y="173">4 pm</text>
        <text x="296" y="173">9 pm</text>
      </g>
    </svg>
    <p class="note">
      Summer weekday, modeled. Your bill gives totals, not hours.
    </p>
    <h2 style="margin-top: 26px">Two changes worth about $18 a month</h2>
    <div class="job">
      <span
        ><strong>Dry clothes before 4 pm</strong><br /><span class="note"
          >5 weekday loads × 2.15 kWh × 26¢</span
        ></span
      ><b>$12/mo</b>
    </div>
    <div class="job">
      <span
        ><strong>Run the dishwasher after 9 pm</strong><br /><span class="note"
          >Every weeknight × 1.1 kWh × 26¢</span
        ></span
      ><b>$6/mo</b>
    </div>
    <button>See if a battery pays off</button>
  </main>
</html>
```

## 6. Insight rules

Rules are pure functions. They take typed data and return an ID, values, a range, sources and a template. No language model writes or chooses advice.

### 6.1 Shared definitions

| Term            | Definition                                                                                                                                                                              |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `price(period)` | Delivery, generation and per-kWh surcharges printed on the bill. If missing, the dated SCE table in section 6.4. On a community power bill, generation comes only from the supply page. |
| `peak`, `cheap` | The most and least expensive periods for the bill's plan and season. The peak window comes from the plan: 4–9 pm or 5–8 pm.                                                             |
| `peakKwh`       | kWh bought from SCE in the peak period during this bill.                                                                                                                                |
| `flatShare`     | The share of hours that fall in the peak period. On the 4–9 plan it is about 15% in summer (weekdays only) and 21% in winter. A home above it uses more than an even spread.            |
| `monthCost`     | Current energy charges for one billing period. Past balances, adjustments and yearly settlement amounts are kept apart.                                                                 |
| `loads`         | Dryer 2.15 kWh a load, dishwasher 1.1 kWh, central AC 2.7 kW, EV 0.30 kWh a mile.                                                                                                       |
| Range           | Appliance energy varies by ±15%, a planning assumption. The total shifted never exceeds `peakKwh`.                                                                                      |
| `show`          | A saving of $5 a month or more gets its own item. Smaller ones share one line: "Smaller changes could add about $X."                                                                    |

### 6.2 Rules

"Missing" says what happens without the needed data. A hidden rule never leaves an empty box.

| ID  | Family              | Conditions                                                                         | Computation                                                                                                                                                                                                                                                                                                   | Plain-English template                                                                                                                                                         | Data needed                                       | Missing                                                                                     |
| --- | ------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| W1  | 1. Why it went up   | Two bills, same home. kWh down, cost up                                            | Use = (Q₁−Q₀) × old average price. Timing = Q₁ × Σ(new share − old share) × old price. Price = Σ new kWh × (new price − old price). These add up exactly to the energy change                                                                                                                                 | "Using {n} fewer kWh saved you ${a}. Using more of it from 4 to 9 pm cost you ${b}. Higher prices added ${c}."                                                                 | kWh and price by period, twice                    | One bill: use W2                                                                            |
| W2  | 1                   | One bill, time-of-use plan, peak share > `flatShare`                               | Peak share of kWh compared with peak share of energy cost                                                                                                                                                                                                                                                     | "Only {x}% of your electricity was used from 4 to 9 pm, but it made up {y}% of your energy cost."                                                                              | kWh and price by period                           | Hide                                                                                        |
| W3  | 1                   | Billing period crosses June 1 or October 1, or two bills fall in different seasons | Peak price difference between seasons × `peakKwh`                                                                                                                                                                                                                                                             | "Summer prices started on June 1. The same evening use now costs about ${a} more a month."                                                                                     | Dates, plan                                       | Hide                                                                                        |
| W4  | 1                   | Settlement, adjustment or past balance present                                     | Total owed − `monthCost`                                                                                                                                                                                                                                                                                      | "${a} of this bill isn't from this month. It comes from your yearly solar settlement or an adjustment."                                                                        | Those bill lines                                  | If found but unreadable, say the total covers more than one month and show no amount        |
| W5  | 1                   | Last year's daily average on the bill, change ≥ 5%                                 | (this year ÷ last year − 1)                                                                                                                                                                                                                                                                                   | "You used {x}% less per day than this time last year, so your habits aren't what raised this bill."                                                                            | Daily averages                                    | Hide                                                                                        |
| N1  | 2. Credits          | NEM 1 or 2                                                                         | Export value = `price(period)` − 1.164¢ on NEM 2. NEM 1 has no deduction                                                                                                                                                                                                                                      | "Each kWh you send at noon earns about {a}¢. Each kWh you buy at 6 pm costs {b}¢."                                                                                             | NEM version, prices                               | Version unknown: assume NEM 2 and say so                                                    |
| N2  | 2                   | Solar Billing Plan                                                                 | Average export value for the season and hours in section 6.4 against `price(period)`                                                                                                                                                                                                                          | "SCE pays about {a}¢ for a kWh you send at noon and charges {b}¢ at 6 pm. Use your solar at home first."                                                                       | Program, season                                   | Use SCE's published averages, labeled                                                       |
| N3  | 2                   | Net kWh for the year below zero on an NEM bill                                     | Surplus × 1.943¢                                                                                                                                                                                                                                                                                              | "You made more than you used this year. SCE pays about {a}¢ for each extra kWh, so extra panels add little."                                                                   | Year-to-date kWh                                  | Hide                                                                                        |
| N4  | 2                   | NEM 1 or 2 with an approval year                                                   | Approval year + 20                                                                                                                                                                                                                                                                                            | "Your current credit rules last until about {year}, even if you sell the home."                                                                                                | Approval date                                     | Say "20 years from approval"                                                                |
| A1  | 3. Air conditioning | AC in the peak, summer, solar                                                      | 1 to 2 hours × 2.7 kW × peak days × (`price(peak)` − export value at 2 pm)                                                                                                                                                                                                                                    | "Cool the house a few degrees more than usual before 4 pm, while your panels are producing. Then set 78°F until 9. That could save ${a}–${b} a month."                         | AC answer, prices                                 | Hide                                                                                        |
| A2  | 3                   | AC in the peak, summer, no solar                                                   | Same, with (`price(peak)` − `price(cheap)`)                                                                                                                                                                                                                                                                   | "Cool the house before 4 pm, then set 78°F until 9. That could save ${a}–${b} a month."                                                                                        | AC answer, prices                                 | Hide                                                                                        |
| L1  | 4. Shiftable loads  | Dryer loads in the peak > 0                                                        | Loads × share on peak days × 2.15 × (peak − cheap)                                                                                                                                                                                                                                                            | "Dry clothes before 4 pm or after 9 pm. {n} loads a week would save ${a}–${b} a month."                                                                                        | Loads a week, prices                              | Hide                                                                                        |
| L2  | 4                   | Dishwasher runs in the peak > 0                                                    | Runs × share on peak days × 1.1 × (peak − cheap)                                                                                                                                                                                                                                                              | "Start the dishwasher after 9 pm to save about ${a} a month."                                                                                                                  | Runs a week, prices                               | Hide                                                                                        |
| L3  | 4                   | Peak share > `flatShare` and no load answers                                       | 10% of `peakKwh` × (peak − cheap)                                                                                                                                                                                                                                                                             | "Moving one in ten evening kWh would save about ${a} a month."                                                                                                                 | `peakKwh`, prices                                 | Hide                                                                                        |
| E1  | 5. EV               | Has EV                                                                             | Miles ÷ 12 × 0.30 × price at the charging time, divided by `monthCost`                                                                                                                                                                                                                                        | "Your EV uses about {n} kWh a month. That's roughly ${a}, or {x}% of this bill."                                                                                               | Miles, charging time                              | Use 10,812 miles a year, labeled                                                            |
| E2  | 5                   | EV, solar                                                                          | Cost of charging from 10 am to 3 pm, using lost export credits, against the current time                                                                                                                                                                                                                      | "Charge between 10 am and 3 pm, while your panels are producing, to save ${a}–${b} a month."                                                                                   | E1, NEM version                                   | Assume NEM 2                                                                                |
| E3  | 5                   | EV, no solar                                                                       | Same, with the cheapest period that fits the charging time                                                                                                                                                                                                                                                    | "Charge after 9 pm to save about ${a} a month." In winter, 8 am to 4 pm is cheaper still                                                                                       | E1, prices                                        | Hide                                                                                        |
| E4  | 5                   | Planning an EV                                                                     | E1's kWh at the best and worst times                                                                                                                                                                                                                                                                          | "An EV would add about ${a} a month if you charge after 9 pm, or ${b} from 4 to 9 pm."                                                                                         | Miles                                             | Use 10,812 miles, labeled                                                                   |
| S1  | Solar check         | Solar, PVWatts result                                                              | Used at home = production − exports. Show only if exports ≤ production                                                                                                                                                                                                                                        | "Your panels made about {p} kWh. Your home used {u} right away, so SCE only saw the {e} you sent."                                                                             | Production, exports                               | Explain without numbers                                                                     |
| S2  | Solar check         | Exports > estimated production                                                     | None                                                                                                                                                                                                                                                                                                          | "Your bill shows more solar than our estimate. Check the panel count."                                                                                                         | Same                                              | Hide                                                                                        |
| B1  | 6. Battery          | No battery                                                                         | Section 6.3. Evening use covered = smaller of daily `peakKwh` and 12.5 kWh × remaining capacity                                                                                                                                                                                                               | "Paid in cash, a battery would leave you ${a} ahead to ${b} behind after 10 years."                                                                                            | `peakKwh`, program, prices                        | Ask for a second season's bill if only one season is known, and label the year as estimated |
| U1  | 7. Upgrades         | No solar                                                                           | Panels, then panels with a battery. New solar uses the Solar Billing Plan and TOU-D-PRIME                                                                                                                                                                                                                     | "Panels could save about ${a} a year. With a battery, about ${b}."                                                                                                             | Yearly kWh, PVWatts, roof size                    | Use this bill × 12, labeled as rough                                                        |
| U2  | 7                   | Solar                                                                              | Added panels, with cash, loan and lease at 10, 15 and 20 years. Each added kWh is valued as an export, because the current panels already cover daytime use. On NEM 1 and 2, the largest size compared is the greater of 10% of the system or 1 kW. On NEM, kWh beyond the home's yearly use are worth 1.943¢ | "Adding {k} kW could leave you ${a} to ${b} ahead after 15 years if you pay cash. {k} kW is the most you can add and keep your credit rules. Confirm with SCE before signing." | System size, program, PVWatts, prices             | Size unknown: compare 1 kW, labeled. Program unknown: assume NEM 2                          |
| U3  | 7                   | Solar, no battery                                                                  | Added panels (U2) plus a battery (B1), with the same comparison and size limit. Savings and costs are added before financing                                                                                                                                                                                  | "Panels and a battery together could leave you ${a} to ${b} ahead after 15 years. The {panels or battery} does most of the work."                                              | Same as U2 and B1                                 | Show U2 and B1 separately if only one can be computed                                       |
| R1  | 8. Rates            | Always                                                                             | Bill's energy cost × CPUC ratios: 1.018 (2027), 1.073 (2028), 1.174 (2029)                                                                                                                                                                                                                                    | "If you change nothing, the same use could cost about ${a} a month in 2029." Adds the EV from E4 if planned                                                                    | `monthCost`                                       | Hide                                                                                        |
| R2  | 8                   | Always, as context below R1 or R3                                                  | SCE residential average: 16.3¢ in 2018 to 31.5¢ in 2025                                                                                                                                                                                                                                                       | "For context, SCE's average price nearly doubled between 2018 and 2025. It has been about flat since 2023."                                                                    | None                                              | Never missing                                                                               |
| R3  | 8                   | Two or more bills, same home                                                       | For each period and season, latest `price(period)` against the earliest one saved                                                                                                                                                                                                                             | "Your peak price went from {a}¢ to {b}¢ per kWh between {month} and {month}."                                                                                                  | Price by period on two bills from the same season | Same season not available twice: show the prices without comparing them. One bill: R2 only  |

R3 shows the household's own price history, R2 gives SCE's average as context, and R1 is the projection. Each rule has a test for its condition, its limit and its missing-data case.

**Worked check for W1.** Prices are exactly 60.4¢ at peak and 34.4¢ off-peak on both bills.

|              | Peak kWh | Off-peak kWh | Energy cost                           |
| ------------ | -------- | ------------ | ------------------------------------- |
| Earlier bill | 136      | 484          | 136 × $0.604 + 484 × $0.344 = $248.64 |
| Later bill   | 222      | 363          | 222 × $0.604 + 363 × $0.344 = $258.96 |
| Change       | +86      | −121         | **+$10.32**                           |

Using 35 fewer kWh changes the cost by −35 × $248.64 ÷ 620 = −$14.04. Timing accounts for +$24.36. Price accounts for $0. The parts add up to +$10.32. The test uses unrounded values and requires the parts to equal the change. Rounding happens only on screen.

### 6.3 Upgrade formulas

- **Yearly battery saving** = Σ over day types of days × (evening kWh covered × peak price − evening kWh covered ÷ 0.85 × charging cost). Charging cost is the lost export credit for solar homes and the cheapest price for others.
- **Saving over N years** grows with electricity prices and shrinks with wear. Prices follow the CPUC forecast to 2029, then 3% to 5% a year. Batteries lose 2% of capacity a year and panels 0.75%.
- **Cash** = savings − price − battery replacement cost.
- **Battery replacement.** A battery is expected to last 15 years, so a second one is bought at year 15. At 20 years it has 10 of its 15 years left. The comparison subtracts that remaining value, so only a third of its price counts: $14,125 − $9,417 = $4,708. This was chosen over stopping at 15 years because the product owner asked for a 20-year view, and it charges each year only for the battery life it uses. The remaining value is an accounting estimate, not a resale price. The first battery's remaining value at 10 years is not counted, so the 10-year result is cautious.
- **Loan** = savings − payments made − balance still owed − battery replacement cost. The default is 15 years, shown at both 5.24% and 11.90%. The second battery is paid in cash.
- **Added panels** = kWh a year × export value. On NEM, the value follows the same price growth. On the Solar Billing Plan, it is held flat, because export prices are set apart from retail prices.
- **Both** = the two savings and the two prices added together, then financed.
- **Lease** = the highest first-year monthly payment that still saves money, with a 2% yearly increase. No reliable public price for a lease was found, so the user enters the payment from a quote to see a result.
- **Price** is editable. Defaults are in section 6.4. The result always says whether it used a quote or a default.

**Example.** The battery holds 12.5 kWh, costs $14,125 and covers 8 kWh every evening. Added panels are 1 kW, cost $3,300 and make 1,600 kWh a year, 40% of it in summer. That output is an example until PVWatts supplies the home's own. Prices rise 4% a year. Loans show the result at 5.24%, then at 11.90%.

| Home                      | Upgrade            | First-year saving | Payment           | 10 years             | 15 years             | 20 years             |
| ------------------------- | ------------------ | ----------------- | ----------------- | -------------------- | -------------------- | -------------------- |
| NEM 2, 4–9 plan           | Add 1 kW of panels | $522              | Cash              | +$2,741              | +$6,560              | +$11,034             |
|                           |                    |                   | Loan              | +$1,463 to −$461     | +$5,088 to +$2,769   | +$9,562 to +$7,244   |
|                           |                    |                   | Lease saves below | $46 a month          | $48                  | $49                  |
|                           | Add a battery      | $440              | Cash              | −$9,320              | −$6,552              | −$8,216              |
|                           |                    |                   | Loan              | −$14,790 to −$23,026 | −$12,852 to −$22,778 | −$14,517 to −$24,442 |
|                           |                    |                   | Lease saves below | $37 a month          | $36                  | $36                  |
|                           | Both               | $962              | Cash              | −$6,579              | +$8                  | +$2,818              |
|                           |                    |                   | Loan              | −$13,327 to −$23,487 | −$7,764 to −$20,009  | −$4,954 to −$17,199  |
|                           |                    |                   | Lease saves below | $83 a month          | $84                  | $86                  |
| Solar Billing Plan, PRIME | Add 1 kW of panels | $67               | Cash              | −$2,650              | −$2,343              | −$2,048              |
|                           |                    |                   | Loan              | −$3,928 to −$5,852   | −$3,815 to −$6,134   | −$3,519 to −$5,838   |
|                           |                    |                   | Lease saves below | $5 a month           | $5                   | $4                   |
|                           | Add a battery      | $1,310            | Cash              | +$162                | +$8,392              | +$12,734             |
|                           |                    |                   | Loan              | −$5,308 to −$13,544  | +$2,092 to −$7,834   | +$6,434 to −$3,492   |
|                           |                    |                   | Lease saves below | $109 a month         | $108                 | $108                 |
|                           | Both               | $1,377            | Cash              | −$2,488              | +$6,049              | +$10,686             |
|                           |                    |                   | Loan              | −$9,236 to −$19,396  | −$1,724 to −$13,968  | +$2,914 to −$9,330   |
|                           |                    |                   | Lease saves below | $114 a month         | $113                 | $113                 |
| No solar, PRIME           | Battery only       | $529              | Cash              | −$8,355              | −$5,031              | −$6,084              |
|                           |                    |                   | Loan              | −$13,825 to −$22,061 | −$11,331 to −$21,257 | −$12,384 to −$22,310 |
|                           |                    |                   | Lease saves below | $44 a month          | $44                  | $44                  |

On NEM 2, extra panels pay off and a battery doesn't. On the Solar Billing Plan, a battery can pay off and extra panels don't. Small panel jobs often cost more per watt than the $3.30 used here, so a real quote matters. Backup power during outages has value too, but the app doesn't price it.

### 6.4 Assumptions

One file per topic holds these values with `source`, `effectiveDate` and `checkedDate`.

| Assumption                           | Value                                                                                                      | Source                              |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| TOU-D-4-9PM, all-in, ¢/kWh           | Summer 60.4 peak, 46.1 weekend 4–9 pm, 34.4 other. Winter 51.9 evening, 37.6 night, 33.4 from 8 am to 4 pm | SCE Schedule TOU-D, October 1, 2026 |
| TOU-D-5-8PM                          | Summer 73.7, 53.0, 35.4. Winter 57.1, 38.8, 33.4 (8 am to 5 pm)                                            | Same                                |
| TOU-D-PRIME                          | Summer 62.4, 40.9, 27.8. Winter 46.3, 31.5, 26.2                                                           | Same                                |
| Tiered plan D                        | 31.4 up to the baseline, 40.5 above it                                                                     | Schedule D                          |
| Baseline credit and fixed charge     | 9.1¢ per kWh, not on PRIME. $0.794 a day                                                                   | Schedule TOU-D                      |
| Seasons                              | Summer June 1 to September 30                                                                              | Schedule TOU-D                      |
| Charges not covered by NEM 2 credits | 1.164¢ per kWh                                                                                             | Sum of tariff components            |
| Solar Billing Plan export averages   | Summer 6¢ (6 am–4 pm), 21¢ (4–9 pm), 12¢ (9 pm–6 am). Winter 3¢, 10¢, 10¢                                  | SCE, 2026                           |
| Export bonus                         | 1.6¢ for 2026 applications, 0.8¢ for 2027, for 9 years                                                     | Schedule NBT                        |
| Yearly surplus payment               | 1.943¢ per kWh, December 2026                                                                              | SCE                                 |
| Rate forecast                        | 32.8¢ (2026), 33.4¢, 35.2¢, 38.5¢ (2029)                                                                   | CPUC 2026 SB 695 report             |
| Solar price                          | $3.30 per watt                                                                                             | Berkeley Lab, California median     |
| Battery price                        | $1,130 per kWh                                                                                             | EnergySage, first half of 2026      |
| Battery life and efficiency          | 15 years, 85%                                                                                              | NREL ATB 2025                       |
| Loan rate                            | 5.24% (vendor sample) to 11.90% (bank personal loans, August 2026)                                         | Solar.com, Federal Reserve G.19     |
| Lease                                | 20 to 25 years, rising 1% to 3% a year                                                                     | EnergySage                          |
| Federal tax credit                   | None for systems finished after 2025                                                                       | IRS                                 |
| Panel                                | 400 W and 1.96 m²                                                                                          | Google Solar default                |

## 7. Target architecture

### 7.1 Folders

```text
shared/
  contracts/   bill, home, roof, production, analysis, account, error, health
  rates/       sce (dated prices and hours), baseline, territory, assumptions
  insights/    prices, dayModel, finance, nem, and one file per rule family
server/
  index.ts     starts the app
  app.ts       middleware and routes
  errors.ts    AppError and the error middleware
  limits.ts    rate limits stored in MongoDB
  guest.ts     guest allowance
  account.ts   Better Auth, delete account
  homes.ts     saved homes and bills
  database.ts
  clients/     GoogleClient, PvwattsClient, BillPhotoReader
src/
  main.tsx, App.tsx, api.ts
  bill/        PDF reading and SCE parsing
  draft/       reducer, storage, next step
  start/       onboarding screens
  summary/     the four views
  homes/       dashboard, account, sign-in
  charts/  ui/  styles/
```

Rules live in `shared/` because the server runs them for the analysis and the browser reruns them when the user moves a slider. Tests sit beside the code they cover.

### 7.2 Contracts

Every shape is a Zod schema in `shared/contracts/`. Types are inferred.

| Contract                                                                                                     | Status                                                                | Contents                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BillReading`                                                                                                | New, replaces the bill half of `homeSchema`                           | Issuer, dates, plan, seasonal periods with imports, exports and prices, charges, adjustments, program evidence, community provider, daily averages. Every value is optional except issuer and dates |
| `PhotoReadRequest`, `PhotoReadResponse`                                                                      | New, replaces `documentRequest`, `scanResult` and `billDraft`         | Up to 10 page images → `BillReading`                                                                                                                                                                |
| `HomeLocation`                                                                                               | New, replaces `confirmedHome`, `roofRequest` and `roofResponse`       | Address, place ID, building location                                                                                                                                                                |
| `RoofRequest`, `RoofResult`                                                                                  | New, replaces `roofDetectionRequest` and `roofDetectionResponse`      | Center → found (outlines, area, estimated count, capture date, roof capacity), none found, wrong building, no coverage                                                                              |
| `ProductionRequest`, `Production`                                                                            | Merged from `solarRequest`, `solarResponse` and `hourlySolarResponse` | Location, kW, tilt, direction → 12 monthly totals and a typical 24-hour day for each month                                                                                                          |
| `HomeAnswers`                                                                                                | New, replaces `routineSchema` and `chargingPlan`                      | Evening use, EV, battery                                                                                                                                                                            |
| `SolarProgram`                                                                                               | New                                                                   | NEM 1, NEM 2 or Solar Billing Plan, plus how it was decided: bill, answer or assumed                                                                                                                |
| `AnalysisRequest`, `Analysis`, `Insight`                                                                     | New                                                                   | Inputs → insights with values, range, sources and estimate label                                                                                                                                    |
| `SavedHome`, `HomeList`, `HomeUpdate`                                                                        | New, replaces `profileSchema`, `savedHousehold` and `savedReport`     | Location, panels, answers, bills, revision                                                                                                                                                          |
| `ApiError`                                                                                                   | New, replaces the four failure schemas                                | `code`, `message`, `retryable`, optional `retryAfter`                                                                                                                                               |
| Provider schemas                                                                                             | New, server only                                                      | Google Solar, Google Geocoding, PVWatts, OpenAI output                                                                                                                                              |
| `accountMode`, `localLink`, health                                                                           | Kept                                                                  | Local sign-in in development                                                                                                                                                                        |
| `locationRequest`, `countRequest`, `suggestRequest`, `googleMapsEmbedUrl`, `reviewWrite` and their responses | Removed                                                               | No longer used                                                                                                                                                                                      |

### 7.3 Endpoints

| Endpoint                                                                | Status  | Notes                                                                                               |
| ----------------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------- |
| `POST /api/bills/photo`                                                 | New     | Replaces `/api/bill/scan` and `/api/bill/extract`. Needs a guest or account session                 |
| `POST /api/address`                                                     | New     | Finds the building location of the bill's address with Google Geocoding. Replaces `/api/solar/roof` |
| `POST /api/roof`                                                        | New     | Google Solar. Replaces `/api/solar/roof-detection` and `/api/solar/count`                           |
| `POST /api/production`                                                  | Merged  | Replaces `/api/solar/estimate` and `/api/solar/hourly`. Results are cached by rounded inputs        |
| `POST /api/analysis`                                                    | New     | Checks the allowance, confirms the bill is SCE and returns insights                                 |
| `GET /api/homes`, `GET`, `PUT` and `DELETE /api/homes/:id`              | New     | Replace `/api/account/profile`. A stale revision returns 409                                        |
| `PUT` and `DELETE /api/homes/:id/bills/:month`                          | New     | Bill history                                                                                        |
| `DELETE /api/account`                                                   | New     | Deletes the user, homes and sessions                                                                |
| `/api/auth/*`, `/api/account/mode`, `/api/account/test`, `/api/health`  | Kept    | The test route stays off in production                                                              |
| `/api/solar/location`, `/api/solar/suggest`, `/api/account/roof-review` | Removed | Dead or replaced                                                                                    |

### 7.4 Service clients

- **`ApiClient`** (browser): one `request(path, schema, body, signal)` function. It sets headers, parses success and error bodies, and turns a lost connection into a retryable error. No component calls `fetch`.
- **`GoogleClient`**: geocoding and roof detection with one server key, a timeout and the shared daily quota. It returns the panel estimate: outlined area ÷ 1.96 m², rounded.
- **`PvwattsClient`**: production, key, hourly quota and cache. It fails at startup in production if the key is missing.
- **`BillPhotoReader`**: one OpenAI request with a strict output schema and storage turned off. It first decides whether the document is an SCE bill. Results must pass arithmetic checks: period kWh add up to the total, and lines add up to the charge. Values that fail are dropped.

Each is a class because it holds a key, a quota and a timeout. Everything else stays a function.

### 7.5 Reading a bill

- **SCE check.** The document must name Southern California Edison and contain at least two SCE markers, such as `Your rate:`, `Details of your new charges` or `sce.com`. The server repeats the check on the issuer and plan it receives.
- **Plan names.** SCE prints `TOUD-4-9PM` without a hyphen, and adds `(SCE)` on community power bills. One function normalizes every variant.
- **Program.** "Solar Billing Plan" means the new billing. NEM wording with nonbypassable charges means NEM 2. NEM wording without them means NEM 1, which the app confirms with the date question. The words "NEM 1.0" and "NEM 2.0" in notices are ignored.
- **Layouts.** Solar bills changed in June 2026. Tests cover both layouts with synthetic bills, plus settlement, community power, CARE and tiered bills.
- **Memory.** Page canvases are set to zero size after use, and the PDF task is destroyed when reading ends or is canceled.

### 7.6 Errors

| Code                  | Status | User sees                                                              |
| --------------------- | ------ | ---------------------------------------------------------------------- |
| `invalid_request`     | 400    | "Something in that request didn't look right. Check it and try again." |
| `not_sce_bill`        | 422    | The SCE only message                                                   |
| `unreadable_bill`     | 422    | "We couldn't read this bill. Try the PDF from sce.com."                |
| `guest_limit`         | 403    | "Create a free account to add more bills."                             |
| `signed_out`          | 401    | "Your session ended. Sign in to continue." Draft kept                  |
| `changed_elsewhere`   | 409    | "This home changed in another tab. Reload it."                         |
| `too_many_requests`   | 429    | "You've reached the limit. Try again in {time}."                       |
| `service_unavailable` | 503    | Names what is missing and what still works, with **Try again**         |
| `unexpected`          | 500    | "That didn't work. Try again."                                         |

One Express middleware turns every failure into `ApiError`. Unknown `/api` paths return JSON 404. Provider messages, stack traces and keys go to the server log only, without bill contents.

### 7.7 Client state

- **Draft:** one reducer holds the onboarding answers, saved to `localStorage` under a version number. An old or damaged draft is discarded. It holds values from the bill, never the file. Guest drafts expire after 90 days.
- **Server data:** TanStack Query handles requests, cancellation, retry and refresh. This removes the hand-written fetch effects.
- **Navigation:** `nextStep(draft)` is a pure function that returns the first incomplete step. Routes stay in `shared/routes.ts`.
- **Effects** remain only for outside systems: the map, focus after navigation, and sign-out across tabs.

### 7.8 Security and cost

| Limit                | Guest    | Account   | Whole app   |
| -------------------- | -------- | --------- | ----------- |
| Successful analyses  | 1 bill   | 120 bills | None        |
| Photo reads          | 3 tries  | 20 a day  | 300 a day   |
| Roof checks          | 3        | 10 a day  | 300 a day   |
| Address lookups      | 5        | 20 a day  | 300 a day   |
| Production estimates | 20 a day | 60 a day  | 900 an hour |

- **Guest allowance.** A signed, HttpOnly cookie identifies the guest. MongoDB stores a one-way fingerprint of the analyzed bill, so the same bill can be recalculated freely and a different one is refused. Each IP address can start 5 guest analyses a day. Clearing cookies can get around the cookie, but not the IP limit. This discourages abuse. It does not make it impossible.
- **Whole-app limits** keep Google under its free monthly allowance of 10,000 events per service. The same caps are set in Google Cloud.
- **Keys.** The browser key allows only Maps JavaScript and Places, from this site's addresses. The server key allows only Solar and Geocoding, from the server's IP address. They live in separate Google Cloud projects.
- **Headers.** A Content Security Policy allows this site, Google Maps and nothing else. Security headers apply in every environment.
- **Privacy.** Outlines from Google are never stored. The user's confirmed count is. Google location data is refreshed after 30 days. OpenAI keeps request logs for up to 30 days and doesn't train on API data by default, and the terms say so.

## 8. Removals

| Remove                                                                                  | Why                                                     | Replaced by                                  |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------- |
| `/outage`, `/grid`, `PowerPlan.tsx`                                                     | Out of scope                                            | Nothing                                      |
| `/ev`, `EVPlan.tsx`, `charging.ts`, `us-evs.json`                                       | 30 controls, sample prices, a separate journey          | Three EV questions and rules E1 to E4        |
| `/solar`, `SolarPlan.tsx`, `PagedPicker.tsx`, goal screens                              | Separate journeys                                       | One onboarding                               |
| Manual entry: `HomeIntake.tsx`, `BillQuestion.tsx`, `billQuestions.ts`, `billAmount.ts` | A bill is required                                      | Nothing                                      |
| `RoofMap.tsx`, `HomePin.tsx`, `imagery.ts`, Leaflet                                     | Second map provider                                     | Google Maps with `@vis.gl/react-google-maps` |
| `RoofPhoto.tsx`, `locatePanels.ts`, `roof_reviews` collection                           | Second and third panel count, and stored photos         | Google estimate and one number               |
| `GoogleRoofViewer.tsx`, `roofMapUrls.ts`, `googleMaps.ts`                               | Asked users to paste embed code                         | Interactive Google map                       |
| OpenAI panel count                                                                      | Not the single source                                   | Google Solar                                 |
| Tesseract and `scan.ts`                                                                 | Open to abuse, needs a system install, weaker on photos | `BillPhotoReader`                            |
| Esri, Census and Zippopotam.us                                                          | Street-level points and nationwide suggestions          | Google Places and Geocoding                  |
| `SolarChargingReport.tsx`, `solarCharging.ts`                                           | Dense tables and a second production model              | Day cycle and rule E2                        |
| Penpot files, `docs/design/wireframes/`, `docs/design/prototype/`                       | Penpot is retired                                       | `DESIGN.md`                                  |

**Added packages:** `@vis.gl/react-google-maps`, `@tanstack/react-query`, `d3-scale`, `d3-shape` and `@fontsource-variable/archivo`, with types where needed. **Removed packages:** `leaflet`, `@types/leaflet`.

## 9. Backlog

Work in order, on a branch. Each task is one commit that passes `npm run check`, `npm run build` and `npm test`. The work stops for review after each group. `main` receives T02 only together with T05, so it never loses the old screens before the new ones work.

### Blockers and flow

| Task                                                                | Acceptance criteria                                                                                                                                                                                                                                                                       | Depends on |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| **T01. Replace the retiring AI model.** Due before January 14, 2027 | The retirement date and model support are quoted from OpenAI's pages (section 11). The default is `gpt-6-luna`. A synthetic photo bill is read correctly. No code or example names `gpt-4.1-mini`                                                                                         | None       |
| **S01. Google Solar spike**                                         | Google's docs and 10 public roofs with known installed panels show that Building Insights returns existing installations, not only potential layouts. Results are recorded in section 11. If not, work stops and the product owner gets options. No roof screen starts before this passes | None       |
| **T03. Draft and steps**                                            | Reload, Back and a closed tab restore every answer. `nextStep` has a test for each branch in section 4. Progress never decreases after a forward step                                                                                                                                     | None       |
| **T04. SCE check**                                                  | SDG&E, lease and SCE test files give the right message. The wording matches section 4 exactly                                                                                                                                                                                             | None       |
| **T05. New onboarding shell**                                       | Every route in section 4 exists and works with sample data. No screen has more than one primary action                                                                                                                                                                                    | T03        |
| **T02. Remove out-of-scope journeys**                               | `/outage`, `/grid`, `/ev` and `/solar` redirect to `/`. Their code and tests are gone. Merged only together with T05                                                                                                                                                                      | T05        |

### Contracts and API

| Task                                 | Acceptance criteria                                                                                                                                                        | Depends on    |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| **T06. Error model and `ApiClient`** | Invalid JSON and unknown API paths return `ApiError` JSON in every environment. No component calls `fetch`                                                                 | T02           |
| **T07. Contracts**                   | The schemas in section 7.2 exist with valid and invalid tests. Replaced schemas are deleted as their callers move                                                          | T06           |
| **T08. Rates and assumptions**       | Every value in section 6.4 has a source and date. `npm run check` prints a reminder when a table is over 120 days old. 5–8 pm plans use their own hours                    | T07           |
| **T09. SCE parser**                  | Synthetic NEM 1, NEM 2, Solar Billing, community power, settlement, CARE and tiered bills parse. Settlement amounts stay out of `monthCost`                                | T07           |
| **T10. Guest allowance and limits**  | A second, different bill returns 403 even with a cleared draft. The same bill can be recalculated. Limits survive a restart                                                | T06           |
| **T11. `BillPhotoReader`**           | Photos and scanned PDFs return a `BillReading`. Inconsistent totals are dropped. Storage is off. Tesseract is gone                                                         | T01, T07, T10 |
| **T12. `GoogleClient`**              | An address returns a building-level point. Roof results cover all four outcomes. Quotas are enforced. Provider errors never reach the browser                              | S01, T07, T10 |
| **T13. `PvwattsClient`**             | Returns 12 months and typical days. Identical requests use the cache. Production refuses to start without a key                                                            | T07, T10      |
| **T14. Homes API and data move**     | Create, read, update and delete work only for the owner. A script moves saved profiles to the new shape and can run twice safely. `roof_reviews` is dropped after a backup | T07           |
| **T15. Delete account**              | User, homes, sessions and leftover photos are gone. A test checks every collection                                                                                         | T14           |
| **T16. Security headers**            | The policy blocks an injected script in a test, and Google Maps still works                                                                                                | T12           |

### Screens

| Task                                  | Acceptance criteria                                                                                                                                                      | Depends on    |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- |
| **T17. Add bill and returning guest** | Reading can be canceled. Photo notice is visible before choosing a photo. Continue, Start over and Save work                                                             | T04, T09, T11 |
| **T18. Address**                      | Suggestions stay inside SCE's area. Works with a keyboard. An address outside the area offers the bill's address                                                         | T12           |
| **T19. Roof and panels**              | The map centers on the building. The count can be corrected. Reduced motion skips the animation. A home without panels never sees this screen unless the user isn't sure | S01, T12, T18 |
| **T20. Solar date and habits**        | Each answer feeds at least one rule. "Not sure" always leads somewhere. The assumed NEM 2 label appears on affected results                                              | T05           |
| **T21. Sign-in, dashboard and terms** | A guest's draft moves into the new account. Sign-in polling stops after the link expires. Terms name every service that receives data                                    | T14, T17      |

### Insights and charts

| Task                        | Acceptance criteria                                                                                                                                                                                                                                                                                                        | Depends on |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| **T22. Rule engine**        | All 27 rules have condition, limit and missing-data tests. W1's parts equal the energy change exactly, with unrounded values: $10.32 in the worked check. Savings under $5 are grouped                                                                                                                                     | T08, T09   |
| **T23. Upgrade comparison** | Reproduces every row of the example in section 6.3 to the dollar, including panels, battery and both for solar homes. The NEM size limit caps the size compared. The second battery's remaining value is subtracted at 20 years. Loans subtract the balance owed. User quotes replace defaults                             | T22, T13   |
| **T24. Day cycle**          | Opens at the current California time. Works by touch, mouse and keyboard. Changes with date, season, plan and location. Sunrise and sunset match NOAA's calculator within two minutes for three places in SCE's area on four dates, including daylight saving changes. Says "Modeled". Labels pass contrast in both themes | T08, T13   |
| **T25. Remaining charts**   | Each chart in section 5.2 has its empty state, summary and table. Bill history and own prices show a missing month as a gap, tested with a missing bill and a missing value                                                                                                                                                | T22, T23   |
| **T26. Summary views**      | Every item shows **How we got this**. Solar is hidden for homes without panels. Editing an answer returns to the same view                                                                                                                                                                                                 | T22 to T25 |

### Visual polish

| Task                                | Acceptance criteria                                                                                                             | Depends on |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| **T27. Tokens and shared controls** | Tokens match section 5.3. Literal colors appear only in the token file. Button groups keep 12 px gaps                           | T05        |
| **T28. Layout and access review**   | No overflow at 320, 375, 768 and 1280 px in both themes. No axe violations. A full run works with a keyboard and with VoiceOver | T26, T27   |
| **T29. Browser tests**              | New tests cover the guest, account, no-solar, unsupported utility and limit paths in Chromium, Firefox and WebKit               | T26        |
| **T30. Comprehension test**         | Five people, including one teenager, each explain the summary in their own words. Anything two people misread is rewritten      | T28        |

### Docs

| Task                      | Acceptance criteria                                                                                            | Depends on |
| ------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------- |
| **T31. Apply section 10** | Every listed file matches. A search for Penpot, Esri, Tesseract and Zippopotam finds nothing outside this plan | T29        |

T27 can start with T05 so that screens are built once. The order above is for review, not a reason to style twice. `AGENTS.md` should be updated first, before T01, so the rules apply to all the work.

## 10. Documentation edits

Proposed text only. None of it is applied.

### 10.1 `AGENTS.md`

```diff
 # Solar Explorer

-Use Node.js 24 and npm. The app uses React, TypeScript, and Vite.
+Use Node.js 24 and npm. The app uses React, Express, MongoDB, TypeScript, and Zod.
+
+The app explains Southern California Edison bills to homeowners. Follow the
+[user flow](docs/design/user-flows.md). SCE is the only supported utility.

 ## Before editing
@@
-- For UI work, read [DESIGN.md](DESIGN.md) and check which choices are still drafts.
+- For UI work, read [DESIGN.md](DESIGN.md). Every screen must tell the user something the bill doesn't.
+- Write all interface text, code, and docs in English.
+- Advice comes from rules in `shared/insights/`, never from a language model. Give each number a source.
+- Keep SCE prices and assumptions in `shared/rates/` with their source and date.
+- Use Google for maps, addresses, and roof detection. Don't add a second provider.
+- Call the API through `src/api.ts`. Call providers through `server/clients/`.
 - Before changing code, configuration, or dependencies, review the latest official docs, examples, and relevant release notes. Follow recommendations compatible with the installed versions.
@@
 - Link the official sources behind key decisions and flag anything you couldn't verify.
+- Don't add co-author trailers, "generated by" notes, badges, or signatures to commits, code, docs, or the interface.
```

In `.agents/skills/solar-api-contracts/SKILL.md`, change step 3 from "For PVWatts" to "For PVWatts, Google, and OpenAI".

### 10.2 `README.md`

Replace the whole file.

````markdown
# Solar Explorer

Solar Explorer explains Southern California Edison (SCE) bills in plain English. Add a bill and it shows why the total changed, when electricity costs the most, what solar credits are worth, and whether a battery or solar panels would pay off.

[User flow](docs/design/user-flows.md) · [Design](DESIGN.md) · [API setup](docs/architecture/api-integration.md) · [Contracts](docs/architecture/contracts.md)

## Run it locally

You need Node.js 24, npm, and MongoDB 8.

```sh
npm ci
cp server/.env.example server/.env
npm run dev:api
```

In a second terminal, run `npm run dev` and open the address Vite prints. `/api/health` should return `{"status":"ok"}`.

PDF bills work without any keys. Address search, roof detection, photo reading, and email need the keys in [API setup](docs/architecture/api-integration.md). Without email keys, development uses a local sign-in link.

## How it works

1. The browser reads a PDF bill. The server sends photos to OpenAI to be read. Files are never stored.
2. Google finds the home and outlines its panels. The user confirms the count.
3. PVWatts estimates solar production.
4. Fixed rules in `shared/insights/` turn those values into advice. Each number shows its source.

Guests can analyze one bill. An account keeps several homes and their bill history.

## Commands

| Command            | What it does                                       |
| ------------------ | -------------------------------------------------- |
| `npm run check`    | Checks formatting, lint, and types                 |
| `npm test`         | Tests rules, contracts, bill reading, and accounts |
| `npm run test:e2e` | Builds the app and runs browser tests              |
| `npm run build`    | Builds the frontend into `dist/`                   |
| `npm start`        | Serves the API and the built app                   |

Tests create and remove their own MongoDB database. Set `TEST_MONGODB_URI` to use another server.

## Deploy

Build, set the variables in [API setup](docs/architecture/api-integration.md), and run `NODE_ENV=production npm start` behind one HTTPS proxy. Before launch, check email delivery, key restrictions, daily quotas, and the date on the SCE price tables.
````

### 10.3 `docs/design.md`

Replace the whole file. Delete `docs/design/design-system.md`, `docs/design/wireframes/` and `docs/design/prototype/`.

```markdown
# Design guide

[DESIGN.md](../DESIGN.md) holds the look: colors, type, controls, and charts. `src/styles/tokens.css` is where those values live in code. Change both together.

[User flow](design/user-flows.md) holds the order of the screens and what each one is for.

## Reviewing a screen

- It tells the user something the bill doesn't.
- A 15-year-old can explain it after one read.
- It has one main action.
- Estimated numbers say "Estimated", and their source is one tap away.
- It works at 320, 375, 768, and 1280 px, in light and dark, with a keyboard.
- Loading, empty, and failed states are designed, not leftovers.
```

`DESIGN.md` is also rewritten: remove "Penpot review pending" and the draft wording, and replace its values with the tokens, type and rules in section 5.3 and the charts in section 5.2.

### 10.4 `docs/product/requirements.md`

Replace the whole file.

```markdown
# Product requirements

Solar Explorer helps SCE homeowners understand their electricity bill and decide what to do about it. Many see their use go down and their bill go up, and can't tell why.

## Who it's for

Homeowners in SCE's area who are practical and not interested in energy jargon. A 40-year-old who rarely reads the bill and a 15-year-old should both understand every screen.

## What it must do

- Accept an SCE bill as a PDF or photo, and refuse other utilities politely.
- Explain why the bill changed: use, timing, or price.
- Show when electricity is cheap, when it is expensive, and when panels produce.
- Work out the NEM version and explain what each exported kWh is worth.
- Suggest changes to air conditioning, laundry, dishwashing, and EV charging, with monthly savings.
- Compare a battery or solar by cash, loan, and lease over 10, 15, and 20 years.
- Project the bill to 2029.
- Let a guest analyze one bill. Save homes and history with an account.

## Rules

- Advice comes from fixed rules, and every number shows its source.
- Estimates are labeled, and assumptions are visible.
- Savings under $5 a month are grouped.
- Bill files are never stored.

## Not included

Other utilities, typing in a bill by hand, outage planning, and hourly meter data.
```

### 10.5 `docs/product/user-stories.md`

Replace the whole file.

```markdown
# User stories

| As a homeowner, I want to…                 | So I can…                                  |
| ------------------------------------------ | ------------------------------------------ |
| Add my bill without typing numbers         | Get an answer in a few minutes             |
| See why I paid more after using less       | Know whether it was timing, price, or use  |
| See what my home is doing at 5 pm          | Know when to run the dryer                 |
| Confirm my roof and panel count            | Trust the solar estimate                   |
| Know what my exported solar is worth       | Decide whether to use it at home           |
| See what charging an EV adds to my bill    | Pick a cheaper time, or plan for a new car |
| Compare cash, loan, and lease for upgrades | Judge a salesperson's quote                |
| Leave and come back                        | Continue where I stopped                   |
| Save my homes and bills                    | Watch how my bill changes over time        |
| Delete my account                          | Remove everything the app kept             |

The [user flow](../design/user-flows.md) shows where each story happens.
```

### 10.6 `docs/architecture/api-integration.md`

Replace the whole file.

```markdown
# API setup

All providers are called from the server, except the Google map and address search. Each provider has one class in `server/clients/`.

| Provider                       | Used for                  | Variable                                | Limit                       |
| ------------------------------ | ------------------------- | --------------------------------------- | --------------------------- |
| Google Maps JavaScript, Places | Map, address search       | `VITE_GOOGLE_MAPS_KEY`                  | Daily quota in Google Cloud |
| Google Geocoding, Solar        | Building location, panels | `GOOGLE_SERVER_KEY`                     | 300 a day each              |
| PVWatts V8                     | Solar production          | `PVWATTS_API_KEY`                       | 1,000 an hour per key       |
| OpenAI                         | Reading bill photos       | `OPENAI_API_KEY`, `OPENAI_MODEL`        | 300 a day                   |
| Resend                         | Sign-in email             | `RESEND_API_KEY`, `MAIL_FROM`           | 100 a day on the free plan  |
| MongoDB                        | Accounts, homes, limits   | `MONGODB_URI`, `MONGODB_DB`             | None                        |
| Better Auth                    | Sessions                  | `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` | None                        |

## Google keys

Use two keys in separate projects. Restrict the browser key to Maps JavaScript and Places, and to this site's addresses. Restrict the server key to Geocoding and Solar, and to the server's IP address. Set daily quotas in Google Cloud as well, because budget alerts don't stop spending.

Google Solar returns the outline of existing panel areas, not a count. The app divides the area by 1.96 m², a typical 400 W panel, and asks the user to confirm. Outlines are never stored. Don't show Google data beside another provider's map.

## PVWatts

Requests use the confirmed roof location, panel count × 400 W, 20° tilt, 180° direction, and 14% losses. The user can change them. Results describe a typical weather year, not this month's weather. Production requires a registered key.

## Bill photos

Photos and scanned PDFs go to OpenAI with storage turned off and a strict output schema. The reader first decides whether the document is an SCE bill. Values that don't add up are dropped. OpenAI may keep request logs for up to 30 days. The terms page says so. Check the model's [retirement date](https://developers.openai.com/api/docs/deprecations) each quarter.

## Errors

Every failure returns `ApiError` from `shared/contracts/error.ts`. Provider messages, keys, and bill contents never reach the browser.

## SCE prices

`shared/rates/sce.ts` holds tariff prices with their effective date. SCE changed prices three times in 2026, so check for updates every quarter. Use the tariff, not the sce.com page, which leaves out the Fixed Recovery Charge.
```

### 10.7 `docs/architecture/contracts.md`

Keep the file and make these changes.

````diff
-| PVWatts → server | Validate with a server-only provider schema. Map validated fields into the public response. See the [integration plan](api-integration.md).                        |
+| Provider → server | Validate Google, PVWatts, and OpenAI responses with server-only schemas. Map validated fields into the public response. See [API setup](api-integration.md). |
+| Bill → app        | Validate parsed bills with `BillReading`, whether they come from the browser's PDF reader or the photo reader. A missing value stays missing. Never guess it. |
+| Browser storage → app | Validate the saved draft and its version. Discard it if it doesn't match. |
@@
-For example, a client can consume the health response with the shared module.
+The browser uses one client for every request. It checks the status, parses
+the body with the shared schema, and turns failures into `ApiError`.

 ```ts
-const response = await fetch(healthPath)
-if (!response.ok) throw new Error('Health check failed')
-const health = healthResponseSchema.parse(await response.json())
+const health = await api.request(healthPath, healthResponseSchema)
 ```
@@
-Use a [codec](https://zod.dev/codecs) only for reversible conversions. The
-[PVWatts example](api-integration.md#example-mapping) deliberately drops fields.
+Use a [codec](https://zod.dev/codecs) only for reversible conversions.
+
+## One error contract
+
+Every endpoint fails with `ApiError`: a stable `code`, a plain-English
+`message`, and `retryable`. Throw `AppError` in a route and let the error
+middleware respond. Don't add failure schemas per feature.
````

### 10.8 `docs/design/user-flows.md`

Replace the whole file with this opening, followed by the diagram, the numbered steps, the returning guest paragraph and the "Going back without losing data" list from section 4, unchanged.

```markdown
# User flow

Everyone follows one path. Screens that don't apply to a home are skipped.

Each screen must tell the user something the bill doesn't. Progress never moves backward unless the user chooses to edit an answer.
```

## 11. Sources and unverified items

Checked on December 16, 2026.

### Sources

| Topic                                                    | Source                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SCE prices, hours, baseline, NEM and Solar Billing rules | [SCE tariff books](https://www.sce.com/regulatory/regulatory-information/tariff-books/rates-pricing-choices): schedules D, TOU-D, NEM, NEM-ST and NBT, and Preliminary Statement H                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Export prices and bonus                                  | [SCE Solar Billing Plan](https://www.sce.com/clean-energy-efficiency/solar-generating-your-own-power/billing-incentives/solar-billing-plan)                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Yearly surplus payment                                   | [SCE net surplus compensation](https://www.sce.com/regulatory/regulatory-information/ferc-Standards-conduct/tariff-books/rates-pricing-choices/net-surplus-compensation)                                                                                                                                                                                                                                                                                                                                                                                                                                |
| NEM 1 closing date                                       | [CPUC NEM 2.0 lookback study](https://www.cpuc.ca.gov/-/media/cpuc-website/divisions/energy-division/documents/net-energy-metering-nem/nemrevisit/nem-2_lookback_study.pdf)                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Bill wording                                             | SCE sample bills: [NEM 1](https://www.sce.com/sites/default/files/custom-files/PDF_Files/NEM-1.0-Bill_Guide_20260625-wcag.pdf), [NEM 2](https://www.sce.com/sites/default/files/custom-files/PDF_Files/NEM-2.0-Bill_Guide_20260625_wcag.pdf), [Solar Billing](https://www.sce.com/sites/default/files/custom-files/PDF_Files/sbp-sample-bill.pdf), [time-of-use](https://www.sce.com/sites/default/files/custom-files/PDF_Files/Time-of-Use_TOU_Bill_Guide_20251113.pdf), [community power](https://www.sce.com/sites/default/files/custom-files/PDF_Files/CCA_Bill_Guide_for_Residential_20251113.pdf) |
| Rate history and forecast                                | [EIA-861](https://www.eia.gov/electricity/data/eia861/), [CPUC 2026 SB 695 report](https://www.cpuc.ca.gov/-/media/cpuc-website/divisions/office-of-governmental-affairs-division/reports/2026/2026-sb-695-report---final.pdf)                                                                                                                                                                                                                                                                                                                                                                          |
| Solar and battery prices                                 | [Berkeley Lab 2026 update](https://emp.lbl.gov/sites/default/files/2026-08/Distributed%20Solar%20&%20Storage-2026%20Data%20Update_FINAL.pdf), [EnergySage, first half of 2026](https://www.energysage.com/news/home-energy-market-h1-2026-highlights/)                                                                                                                                                                                                                                                                                                                                                  |
| Battery life and efficiency                              | [NREL ATB 2025](https://atb.nlr.gov/electricity/2025/residential_battery_storage)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Loans and leases                                         | [Federal Reserve G.19](https://www.federalreserve.gov/releases/g19/current/), [EnergySage loans](https://www.energysage.com/solar/solar-loans/), [EnergySage leases](https://www.energysage.com/solar/solar-leases/), [Solar.com sample](https://www.solar.com/learn/lease-vs-buy-solar-california/)                                                                                                                                                                                                                                                                                                    |
| Tax credit                                               | [IRS FAQ](https://www.irs.gov/newsroom/faqs-for-modification-of-sections-25c-25d-25e-30c-30d-45l-45w-and-179d-under-public-law-119-21-139-stat-72-july-4-2025-commonly-known-as-the-one-big-beautiful-bill-obbb)                                                                                                                                                                                                                                                                                                                                                                                        |
| Appliance and EV energy                                  | [Dryers](https://www.energystar.gov/products/clothes_dryers/key_product_criteria), [dishwashers](https://www.energystar.gov/products/dishwashers/key_product_criteria), [central AC](https://www.energy.gov/cmei/femp/purchasing-energy-efficient-residential-central-air-conditioners), [EVs](https://afdc.energy.gov/fuels/electricity-benefits)                                                                                                                                                                                                                                                      |
| Pre-cooling and 78°F                                     | [SCE conservation tips](https://www.sce.com/customer-service-center/help-center/outages/additional-resources/conserve-energy-usage)                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| SCE territory                                            | [California Energy Commission map layer](https://services3.arcgis.com/bWPjFyq029ChCGur/ArcGIS/rest/services/ElectricLoadServingEntities_IOU_POU/FeatureServer/0)                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Google Solar                                             | [Building Insights](https://developers.google.com/maps/documentation/solar/building-insights), [release notes](https://developers.google.com/maps/documentation/solar/release-notes)                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Google prices, terms and keys                            | [Pricing](https://developers.google.com/maps/billing-and-pricing/pricing), [service terms](https://cloud.google.com/maps-platform/terms/maps-service-terms), [key security](https://developers.google.com/maps/api-security-best-practices)                                                                                                                                                                                                                                                                                                                                                             |
| PVWatts                                                  | [V8 documentation](https://developer.nlr.gov/docs/solar/pvwatts/v8/)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Sign-in                                                  | [Auth.js joins Better Auth](https://better-auth.com/blog/authjs-joins-better-auth)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| OpenAI                                                   | [Model retirements](https://developers.openai.com/api/docs/deprecations), [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna), [data controls](https://developers.openai.com/api/docs/guides/your-data)                                                                                                                                                                                                                                                                                                                                                                              |

### Quotes checked before T01

Read on December 16, 2026.

- [OpenAI deprecations](https://developers.openai.com/api/docs/deprecations) lists, in order, shutdown date, model, status, replacement and announcement date: "Jan 14, 2027", "gpt-4.1-mini, gpt-4.1-mini-2025-04-14", "Deprecated", "gpt-6-luna", "Oct 14, 2026".
- [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna), under Modalities: "Image Input only". Under Features: "Structured outputs Supported".

### Google Solar spike (S01)

Run on December 16, 2026. **Result: passed.** Building Insights returns existing installations.

Google's [release notes](https://developers.google.com/maps/documentation/solar/release-notes) for May 11, 2026 say: "The Solar API detects existing rooftop solar installations based on satellite imagery." The October 28 entry adds "the boundaries of each detected solar array". Potential layouts are a separate field, `solarPotential`.

Ten public or commercial roofs were checked. Their panels were first mapped by OpenStreetMap volunteers, independently of this lookup. "Match" is the share of Google's outlined area that falls on the mapped panels.

| Roof                                     | Google's answer                | Outlined area | Mapped area       | Match                  | Potential panels, not used |
| ---------------------------------------- | ------------------------------ | ------------- | ----------------- | ---------------------- | -------------------------- |
| IKEA, Costa Mesa                         | 15 arrays                      | 2,716 m²      | 2,562 m²          | 78%                    | 6,752                      |
| Clayes Performing Arts Center, Fullerton | 10 arrays                      | 4,437 m²      | 5,769 m²          | 92%                    | 4,658                      |
| Target, Hawthorne                        | 11 arrays                      | 3,859 m²      | 3,812 m²          | 95%                    | 4,891                      |
| Walmart, South Gate                      | 34 arrays                      | 4,159 m²      | 2,873 m²          | 65%                    | 5,488                      |
| Billie Jean King Library, Long Beach     | 14 arrays                      | 2,591 m²      | 2,806 m²          | 99%                    | 2,130                      |
| Lazy Acres, Hermosa Beach                | 5 arrays                       | 987 m²        | 954 m²            | 91%                    | 792                        |
| School C Wing, Irvine                    | 15 arrays                      | 223 m²        | Mapped as points  | Seen in aerial imagery | 222                        |
| School H Wing, Irvine                    | 4 arrays                       | 379 m²        | Mapped as points  | Seen in aerial imagery | 170                        |
| Saddleback College at ATEP, Tustin       | 4 arrays                       | 283 m²        | Mapped as points  | Seen in aerial imagery | 448                        |
| Target, Palm Desert                      | None, but for another building | 0             | Ten arrays mapped | Wrong building         | 48                         |

Three roofs without mapped panels (Temecula library, Murrieta and Menifee city halls) returned none. They still had potential layouts, so potential and existing panels are clearly separate.

**What this changes in the build**

- At Palm Desert, Google returned a different building, 18 × 24 m, that doesn't contain the store. "No panels" is shown only when the confirmed point is inside the building Google returned. Otherwise the app says it couldn't check that roof and asks for the count.
- Google answered one request with a rate-limit error and accepted it moments later. `GoogleClient` retries once, then asks for the count.
- These roofs are larger than homes, and racks on flat roofs leave gaps between panels. The spike proves detection, not the accuracy of the count on a house.

### Unverified

| Item                                                                                                                                                        | What the plan does                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| **UNVERIFIED:** the panel count on houses. S01 proved that arrays are found on large public roofs, not that area ÷ 1.96 m² gives the right number on a home | Always ask the user to confirm. Never use the estimate without that answer            |
| **UNVERIFIED:** `gpt-6-luna` reading a synthetic bill photo. The request is tested with a simulated answer, because no OpenAI key is set                    | Run the live check from T01 when a key is available. Real bills need separate consent |
| **UNVERIFIED:** telling NEM 1 from NEM 2 by nonbypassable charges. Based on one sample of each                                                              | Confirm NEM 1 with the date question                                                  |
| **UNVERIFIED:** how SCE prints the 5–8 pm plan's name                                                                                                       | Accept known variants. Treat others as unknown and use printed prices                 |
| **UNVERIFIED:** SCE's average evening export price. Its own hourly file gives a higher figure                                                               | Use the lower published average                                                       |
| **UNVERIFIED:** the CPUC's typical lease terms. The October 2025 guide doesn't state them                                                                   | Use EnergySage's range                                                                |
| **UNVERIFIED:** a market loan rate for solar, and any public price for leasing a battery                                                                    | Show a loan range and the lease break-even. Ask for a quote                           |
| **UNVERIFIED:** 2% yearly battery wear, 3% to 5% price growth after 2029, ±15% appliance range and 1 to 2 hours of shifted cooling                          | Planning assumptions, labeled in the app and editable where they matter               |
| **UNVERIFIED:** average miles per car (10,812). The federal page didn't load                                                                                | Ask the user. Use it only as a labeled fallback                                       |
| **UNVERIFIED:** that SCE's 10% or 1 kW limit applies only to NEM homes. The Solar Billing rules for additions were not read in detail                       | Show the limit for NEM. Tell every home to confirm with SCE                           |
| **UNVERIFIED:** small panel jobs at $3.30 per watt                                                                                                          | Ask for a quote                                                                       |
| **UNVERIFIED:** whether the California Supreme Court reviewed the March 2026 Solar Billing ruling                                                           | Recheck with the quarterly rate update                                                |
| **UNVERIFIED:** Google Solar coverage across all of SCE's area                                                                                              | The "no coverage" path asks for a count                                               |
| **UNVERIFIED:** SCE prices after January 1, 2027. No notice was found                                                                                       | Recheck in January                                                                    |
