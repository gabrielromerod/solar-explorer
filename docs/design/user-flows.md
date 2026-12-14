# Solar Explorer flows

Open the [local website](http://localhost:5173/). The first screen asks what you want to do. Sign-in opens over the current screen. Escape or the close icon returns to the current selection.

## Lower my bill or just review my bill

The bill journey has three screens. **Your bill** handles file selection and reading. **Questions** collects missing details and household preferences. **Report** shows the results. Photos with a readable grid purchase total, including zero, skip that question. The optional rate selector accepts a named SCE plan, a general plan type, another utility’s plan name or **I’m not sure**.

1. Choose a PDF under 1 MB with up to 10 pages, take or select photos, or select **Start without a bill** to go straight to the home and usage questions. The upper-left arrow returns to goals or to the report when adding another month.
2. Review up to five files at a time. Use the eye to preview a file and the trash icon to remove it. Use the arrows to move between PDF pages and the X to close. Up to ten photos represent one bill. Each PDF represents another bill. Sign in to compare multiple bills.
3. Select **Analyze bill**. PDF.js reads digital text. The local API runs Tesseract on compressed photos and scanned pages. If configured, a separate opt-in sends files to OpenAI for structured extraction.
4. The scan animation runs during reading. Reduced motion skips the animation and its minimum display time. Answer only missing or inconsistent fields, one at a time. Skip an unknown rate plan. Use **Edit details** on the report to correct the latest bill. For manual entry, start with the dollar amount. Confirm the full address in **Questions** before entering usage. For an upload, the address starts with the extracted details. Mark the roof on the map and select **Confirm home**. If imagery is unavailable, continue with the address alone.
5. **Lower my bill** goes straight to appliance questions. **Just review my bill** skips household questions and opens the report. The savings flow asks which appliance runs most, for how long and when. Skip any time. Comparing the same 10 kWh across periods uses matching prices from the same season.
6. Check the amount due, grid purchases, exports, peak share and net usage where available. The local SCE parser derives monthly net use from the differences between cumulative settlement readings. It never treats exports as total solar production. Enter both time-of-use prices and peak usage to estimate savings from shifting demand.
7. Add another month, edit the current bill or explore other goals. Unsaved work stays in the current tab until reset or reload. Save a report to keep it across sessions.

## Other goals

- **Check my roof for solar** reuses the confirmed roof pin. If there is no saved location, confirm the address first. Use a single full US address with ZIP. Suggestions support arrow keys, Enter and Escape. Select **Continue** and mark the roof. Center the home, zoom in and choose **Capture roof photo**. Mark one spot per existing panel or switch to planning a new installation and optionally mark the downhill edge to set direction. Keyboard users can pan with arrow keys and select **Mark center**. Review system size, tilt and direction. On a local photo, tap each panel to mark it and use **Undo** to remove the most recent mark. Enter a count directly to replace the marks. The sketch cannot measure the roof. PVWatts returns annual and monthly estimates. Compare actual monthly generation when available.
- **Check another appliance** under **Lower my bill** totals device watts and hours per day. Continue to solar with the device list retained.
- **Plan electric car charging at home** compares charging times, household outlet types, battery ranges and weekly frequency. It uses confirmed 4–9 pm rates when available. Other cases show labeled sample prices. Set your own prices in **Electricity rates**. Use search for long make and model lists, or use the arrows to page through five choices at a time. Continue to the roof step to compare annual solar generation with charging demand.
- **Keep essentials running during an outage** totals essential devices and hours. This is an energy estimate. It does not size batteries.

## My profile

**Sign in** is always in the header. With local settings, choose **Use local account**. With email enabled, follow the link in the same browser. Sign-in resumes a pending upload or an additional month.

- **Edit name** changes the display name. **Add home** or **Edit home** saves the address and optional roof pin. A matching home skips repeat location questions.
- **Save report** opens the profile. Confirm to save the current set of months, bill details and household answers. The landing page offers **Open saved report**. A different report replaces the saved set only when explicitly selected.
- From EV charging, choose **My profile** and **Save charging plan**. Reopen it with **Open plan**.
- **Remove saved data** clears the saved home, report and charging plan after confirmation. The display name and active work remain. **Sign out** resets the current workspace.

## Recovery

Invalid files leave valid selections intact. Unreadable inputs offer manual completion. Test bad ZIP codes and retry a solar estimate with [simulated provider failure](http://localhost:5173/?view=solar&retry=1). See [API integration](../architecture/api-integration.md) for provider settings.
