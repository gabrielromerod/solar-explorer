# LinkedIn draft

Why is my electricity bill still high if I have solar panels?

That question turned into Solar Explorer, my final software engineering project.

One thing surprised me while reading my Southern California Edison bill. I could see what I bought from the grid and what I sent back. But how much solar power did my home use directly?

I built a tool that combines bill data with PVWatts estimates and shows where each number comes from.

In this 30-second demo, a sample home buys 29% of its grid electricity between 4 and 9 pm. I tried moving four weekly dryer loads outside that window. The estimated difference was $5–$7 a month, without buying any equipment.

The hardest part was keeping measured values and estimates clear on the same screen. I used React, TypeScript, Express and MongoDB, with shared Zod schemas and automated browser tests.

What’s one question you wish your electricity bill answered?

#SoftwareEngineering #React #SolarEnergy

---

## Publishing notes

Attach [the captioned video](solar-explorer.mp4). Use [the report](today.png) as a cover if needed. This draft works before launch. Only add a public link after verifying HTTPS, sign-in, usage limits and the sample on a phone.

**Video description** — Solar Explorer opens an anonymized SCE bill, shows a sample 20-panel roof, asks about evening appliance use, then compares grid purchases with modeled solar production. The final chart suggests drying clothes before 4 pm or after 9 pm.
