# Solar Explorer

Use Node.js 24 and npm. The app uses React, Express, MongoDB, TypeScript, and Zod.

The app explains Southern California Edison bills to homeowners. Follow the
[user flow](docs/design/user-flows.md). SCE is the only supported utility.

## Before editing

- For HTML, CSS, or browser behavior, start with the locally installed Modern Web Guidance skill.
- For API changes, follow [Solar API Contracts](.agents/skills/solar-api-contracts/SKILL.md). Define DTOs once from Zod schemas in `shared/contracts/`.
- For UI work, read [DESIGN.md](DESIGN.md). Every screen must tell the user something the bill doesn't.
- Write all interface text, code, and docs in English.
- Advice comes from rules in `shared/insights/`, never from a language model. Give each number a source.
- Keep SCE prices and assumptions in `shared/rates/` with their source and date.
- Use Google for maps, addresses, and roof detection. Don't add a second provider.
- Use Solar API panel estimates and roof orientation only to estimate production and evaluate upgrades under [Maps Service Specific Terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) §21.1. The roof step must explain how this helps evaluate more panels, a battery or both. Never use it for area statistics, resale or exports. Keep Building Insights data for at most 30 days (section 21.2), never store panel outlines, and save a Google count permanently only after the person confirms it. See [the launch guide](docs/launch.md#2-google-keys-and-quotas).
- Bill photos and scans go to Meta's `muse-ember-1.1` through `server/clients/`. Use only that provider.
- Call the API through `src/api.ts`. Call providers through `server/clients/`.
- Before changing code, configuration, or dependencies, review the latest official docs, examples, and relevant release notes. Follow recommendations compatible with the installed versions.
- Manage dependencies with npm. Keep `package-lock.json` in sync and put development tools in `devDependencies`.

## Before finishing

- Run `npm run check` for formatting, linting, and type checks.
- After code, configuration, or dependency changes, also run `npm run build`.
- Link the official sources behind key decisions and flag anything you couldn't verify.
- Keep commits, code, docs and interface text free of attribution trailers, generation notes, badges and signatures.
