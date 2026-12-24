# LinkedIn draft

Why is my electricity bill still high if I have solar panels?

That question turned into Solar Explorer, my final software engineering project.

One thing surprised me while reading my Southern California Edison bill. I could see what I bought from the grid and what I sent back. But how much solar power did my home use directly?

Solar Explorer is live at https://solarexplorer.top. Choose “Try a sample bill” to explore it without sharing a file.

For a personal report, you can upload a digital SCE bill, center your home on Google Maps and correct the panel estimate. Google Solar identifies the array area. PVWatts estimates how much electricity the system could generate.

In this 30-second demo, a sample home buys 29% of its grid electricity between 4 and 9 pm. I tried moving four weekly dryer loads outside that window. The estimated difference was $5–$7 a month, without buying any equipment.

The hardest part was keeping measured values and estimates clear on the same screen. I used React, TypeScript, Express and MongoDB, with shared Zod schemas and automated browser tests.

What’s one question you wish your electricity bill answered?

#SoftwareEngineering #React #SolarEnergy

---

## Publishing notes

Attach [the captioned video](solar-explorer.mp4). Use [the report](today.png) as a cover if needed. Use the live app link for visitors. Repository and project links require access. Recheck the sample on a physical phone before posting. Keep personal bills and home images out of the demo.

**Video description** — Solar Explorer opens an anonymized SCE bill, shows a sample 20-panel roof, asks about evening appliance use, then compares grid purchases with modeled solar production. The final chart suggests drying clothes before 4 pm or after 9 pm.
