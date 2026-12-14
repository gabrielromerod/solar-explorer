# U.S. EV planner

[Vehicle data](../../../src/us-evs.json) covers battery-electric cars, SUVs, pickups and selected vans for model years 2019–2026. Model years differ from sale dates. The list is a prototype reference, not a national sales inventory. It omits plug-in hybrids and may miss limited runs, imports and some trims. A vehicle tested for the U.S. market may never have reached buyers.

The model list uses [Washington BEV registrations](https://data.wa.gov/Transportation/Electric-Vehicle-Population-Data/f6w7-q2d2) aggregated by make, model and year, supplemented with [EPA test vehicles](https://www.epa.gov/compliance-and-fuel-economy-data/data-cars-used-testing-fuel-economy). Body styles and trims can share a selection. [EV Compare](https://evcompare.org/data/) provides additional U.S. specifications under CC0.

Each combination of make, model, year and version occurs once. The planner treats usableKwh as a planning estimate unless verifiedYears includes that year. Estimates include approximations across related trims and years. They do not account for battery age, replacements or software limits. Do not treat a gross pack rating as verified usable energy.

## Manufacturer references for verified years

- Ford [2023 F-150 Lightning](https://media.ford.com/content/dam/fordmedia/North%20America/US/product/2023/f150lightning/F-150%20Lightning%20Tech%20Specs.pdf) and [2025 F-150 Lightning](https://www.fromtheroad.ford.com/content/dam/fordmediasite/us/en/library/2025/specs/2025-Ford-F-150-Lightning-Technical-Specifications.pdf)
- Ford [2024 Mustang Mach-E](https://media.ford.com/content/dam/fordmedia/North%20America/US/2024/04/09/2024%20Mustang%20Mach-E%20Tech%20Specs.pdf) and [2025 Mustang Mach-E](https://www.fromtheroad.ford.com/content/dam/fordmediasite/us/en/library/2025/specs/2025%20Ford-Mustang-Mach-E-Technical-Specifications.pdf)
- [BMW 2022 i4](https://www.press.bmwgroup.com/deutschland/article/attachment/T0405017DE/634549#page=50)

## Charging assumptions

The planner uses [DOE charging levels](https://afdc.energy.gov/fuels/electricity-stations) with sample power of 1.44 kW for Level 1 and 7.2 kW for Level 2. These are fixed examples. Actual power varies by outlet, equipment and vehicle. Other starts with a 75 kWh estimate. Advanced settings allow adjustments to capacity and efficiency.

Run `node --test src/charging.test.mjs` from the repository root after editing the catalog.
