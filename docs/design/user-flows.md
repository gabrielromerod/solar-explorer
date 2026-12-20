# User flow

The live site has three phases. The [step resolver](../../src/draft/steps.ts) skips questions the bill already answers. A signed-in homeowner starts in **Your homes**.

```mermaid
flowchart TD
  A["Start"] -->|Personal| B{"Digital SCE PDF?"}
  B -->|No| C["Explain the problem and retry for free"]
  C --> A
  B -->|Yes| D{"Guest or account allowed?"}
  D -->|Different guest bill| E["Sign in and choose the bill again"]
  E --> B
  D -->|Busy network| F["Retry next minute"]
  F --> B
  D -->|Yes| G["Confirm or enter service address"]
  A -->|Sample| S{"Riverside example"}
  S -->|Use sample roof| H["Evening habits and EV"]
  S -->|Try own roof| G
  G -->|Solar or unsure| R["Center the map or enter count"]
  R -->|Has panels| N{"Credit program known?"}
  N -->|No| P["Ask about approval date"]
  N -->|Yes| H
  P --> H
  G -->|No solar| H
  R -->|No panels| H
  H --> T["Review the report"]
  T -->|Sample| X["Exit and restore previous draft"]
  T -->|Personal| Y["Save or revisit in Your homes"]
```

**What counts as an attempt?** An unreadable, oversized or non-SCE digital PDF can be retried immediately. The server limits new guest starts from one network to five per minute. The same guest can recalculate their bill. Adding a different bill needs an account. Sample starts have a separate five-per-minute limit. [Limits and recovery](../architecture/system.md#which-limit-applies).

**Sample mode.** The sample banner and **Exit sample** stay visible through the questions and report. The example uses a stored Riverside production estimate. **Check your own roof** opens the normal blank address field and keeps the sample usage separate. Sample data stays in tab storage, never in account history.

1. **Add your bill (`/`).** Choose one original digital SCE PDF under 1 MB with at most 10 pages. The browser extracts fields locally. Guests add one bill. Accounts can add several for the same home. Captured: the values read from the bill.
2. **Reading, on the same page.** The button becomes a progress line with **Cancel**.
   - Another utility: "We currently support Southern California Edison only. More utilities are coming soon."
   - Not a bill, or unreadable: say which, and suggest the PDF from sce.com. This uses no allowance.
   - Allowance used: "Create a free account to add more bills."
3. **Is this your address? (`/start/address`).** The bill's address is filled in with **Yes, continue** and **Use a different address**. If none was found, the Google address field is already open. Captured: address and building location.
4. **Do you have solar panels?** Shown on the address screen, only if the bill has no solar charges. **No** skips the roof and solar program questions.
5. **This is my roof (`/start/roof`).** A Google satellite map is centered on the building. The user drags the map if needed and selects **This is my roof**. The map outlines detected arrays. The count is an area estimate. Correct it with the number field or plus and minus controls. If nothing is found, the user enters a count or selects **No panels**. Captured: roof location and panel count.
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

- Every answer is saved to the draft when it changes. A personal draft supports Back and reload. Sample progress belongs to the current tab.
- Progress counts only the steps this home needs and never moves backward after a forward step.
- Editing an answer from the summary opens that one step with **Save and return**. It doesn't replay later steps.
- A step opened without the data it needs redirects to the first incomplete step, never to an empty page.
- If a changed answer affects another, such as switching to **No panels**, the app removes the dependent results and says so.
