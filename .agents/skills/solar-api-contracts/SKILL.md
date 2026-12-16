---
name: solar-api-contracts
description: Add or review Solar Explorer API routes, shared Zod schemas, DTOs, React API clients, or PVWatts response mappings. Excludes visual-only changes.
---

# Solar Explorer API contracts

Read the [contract guide](../../../docs/architecture/contracts.md) and inspect
the affected producer and consumers. Use the [health contract](../../../shared/contracts/health.ts)
as the smallest example.

1. Reuse or extend the feature module in `shared/contracts/`. Export the route
   and schemas for the payloads the endpoint actually exchanges. Infer DTOs
   with `z.infer`. Avoid duplicate interfaces and unchecked type assertions.
2. Validate incoming data in Express even when the browser already validated it.
   Return the parsed, public response. Parse it again in the client before use.
3. For PVWatts, Google, and OpenAI, keep credentials, provider validation, and mapping in the server.
   Use `.transform()` for simple mappings or a tested pure function for complex
   rules. Validate the mapped DTO with `.pipe(sharedResponseSchema)` or a
   separate parse. Test malformed provider input and invalid mapped output.
   Follow the [integration plan](../../../docs/architecture/api-integration.md).
4. Exercise a valid payload and a malformed one. For contract changes, check
   existing callers and test the route through the Vite proxy when available.
