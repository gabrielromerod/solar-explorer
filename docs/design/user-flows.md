# User flow

Everyone follows one path. Screens that don't apply to a home are skipped.

Each screen must tell the user something the bill doesn't. Progress never moves backward unless the user chooses to edit an answer.

```mermaid
flowchart TD
  A["/ Add your SCE bill"] --> B{"What file is it?"}
  A -->|Try a sample bill| Sample[Illustrated Riverside roof with 20 panels]
  Sample -->|Use this sample roof| P
  Sample -->|Check your own roof| Own[Enter your address]
  Own --> L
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
  S -->|Sample| Exit[Exit sample and restore the previous draft]
  S -->|Personal bill| T{"Signed in?"}
  T -->|Guest| U["Offer an account"]
  T -->|Account| V["/homes dashboard"]
  V -->|Update or add a bill| A
```

**Sample mode.** The sample banner and **Exit sample** stay visible through the questions and report. The example uses a stored Riverside production estimate. **Check your own roof** opens the normal blank address field and keeps the sample usage separate. Sample data stays in tab storage, never in account history.

1. **Add your bill (`/`).** The user picks a PDF or photo. The page says the first bill is free, the file is not stored, and photos are read by Meta. Guests add one bill. Accounts can add several for the same home. Captured: the values read from the bill.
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
   - **Not sure** asks "Did you move in before the panels were installed?", then "When did you move in?"
   - Still unknown: use NEM 2 and say so on every result it affects.
7. **What runs in the evening? (`/start/habits`).** One screen. Air conditioning from 4 to 9 pm, dryer loads and dishwasher runs a week in those hours, and an EV: **Yes**, **Planning to** or **No**. Yes and planning ask for weekly miles and usual charging time. Solar homes are asked whether they have a battery.
8. **Summary (`/summary`).** Four views: **Today**, **Bill**, **Solar** and **Upgrades**. Solar is hidden for homes without panels.
9. **Account offer.** Guests see **Save this home** after the summary. Signing in moves the browser's draft into the account.
10. **Dashboard (`/homes`).** Signed-in visits start here: each home, its latest insight, its bill history and **Add this month's bill**.

**Returning guest.** `/` shows "Your last analysis is still here" with **Continue**, **Start over** and **Save this home**. Start over clears the draft after a confirmation and explains that a new bill needs an account.

**Going back without losing data**

- Every answer is saved to the draft when it changes. Browser Back, a reload and a closed tab all restore it.
- Progress counts only the steps this home needs and never moves backward after a forward step.
- Editing an answer from the summary opens that one step with **Save and return**. It doesn't replay later steps.
- A step opened without the data it needs redirects to the first incomplete step, never to an empty page.
- If a changed answer affects another, such as switching to **No panels**, the app removes the dependent results and says so.
