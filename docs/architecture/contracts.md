# Shared API contracts

This repository has one npm package and two runtimes. Both import public
contracts from `shared/contracts/<feature>.ts`. Keep these modules portable.
They may import Zod and other shared modules. Keep React, Express, Node APIs,
environment variables, and provider-specific fields in their respective layers.

## Define the contract once

[The health contract](../../shared/contracts/health.ts) exports the route,
response schema, and inferred DTO used to describe a successful health check.
[Express](../../server/index.ts) sends the parsed result. The route takes no
input, so it has no request DTO.

For endpoints with input, export a request schema and infer its DTO with
`z.infer<typeof schema>`. Use the same pattern for success and error responses.
Keep JSON values consistent across the network. Convert form strings into
numbers before validating a numeric request. Keep UI state and internal
business types separate from transport data.

## Validate where data crosses a boundary

| Boundary              | Responsibility                                                                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| React → Express       | Validate for immediate feedback. Express independently runs `safeParse` on incoming data and returns a 400 for invalid input. Pass only parsed values to services. |
| Provider → server     | Validate Google, PVWatts, and Meta responses with server-only schemas. Map validated fields into the public response. See [API setup](api-integration.md).         |
| Bill → app            | Validate parsed bills with `BillReading`, whether they come from the browser's PDF reader or the photo reader. A missing value stays missing. Never guess it.      |
| Browser storage → app | Validate the saved draft and its version. Discard it if it doesn't match.                                                                                          |
| Express → React       | Validate the mapped response before sending it. In the client, check the HTTP status and parse the JSON with the matching shared schema before rendering.          |

The browser uses one client for every request. It checks the status, parses
the body with the shared schema, and turns failures into `AppError`, which
carries the fields of `ApiError`.

```ts
const health = await api.request(healthPath, healthResponseSchema)
```

Keep raw provider errors and credentials on the server. Treat invalid provider
data as an upstream failure and invalid server output as an internal failure.
Neither should be reported as a user input error.

## Map provider data to a public DTO

Keep the provider schema and mapper in the server integration. For simple
field renaming or nesting changes, use Zod's [transform](https://zod.dev/api#transforms)
to select public fields, then [pipe](https://zod.dev/api#pipes) the result into
the shared response schema. Return the parsed result. A transform alone does
not validate its output.

If mapping involves calculations or conditional rules, extract a pure function
and test it separately. Keep provider validation separate from output validation
when the caller needs to distinguish upstream errors from mapping bugs.

Infer the public DTO from the shared schema. Use `z.input<typeof mapper>` and
`z.output<typeof mapper>` for the mapper's input and output types when needed.
Use a [codec](https://zod.dev/codecs) only for reversible conversions.

## Bill and roof boundaries

The [analysis endpoint](../../server/analysis.ts) validates the issuer and bill shape before claiming a guest analysis. The [digital reader](../../src/bill/read.ts) rejects non-SCE PDFs before sending a request. Keep both checks. The [retry regression](../../e2e/pdf-history.spec.mjs) covers three rejected PDFs followed by a valid one.

[Roof results](../../shared/contracts/roof.ts) distinguish detected arrays, no arrays, a mismatched building and missing coverage. The server maps geometry to an estimate. The client asks for confirmation before saving a count. Never put polygons in the [saved home](../../shared/contracts/home.ts).

## One error contract

Application endpoints return `ApiError`: a stable `code`, a plain-English
`message`, and `retryable`. Throw `AppError` in a route and let the error
middleware respond. When supplied, `retryAfter` is a duration in seconds. A guest who needs an account and a busy network need different recovery actions. Don't add failure schemas per feature.

The [shared error class](../../shared/contracts/error.ts) reads its retry policy
from the failure code. Use `parseRequest` for ordinary input on both sides of
HTTP. Keep specific handling for an unsupported utility or a missing home.
Use `.parse()` for internal results so an invalid server response cannot be
reported as bad user input. Map provider data inside the provider client's
error handler.

The [Express handler](../../server/errors.ts) sends only the validated public
fields. Logs include the method, route template, status, code and a validation
flag. Keep raw URLs, error stacks, request bodies and provider responses out
of these logs. Only pass user-facing text as a message.

Better Auth and reverse proxies can return other formats. The [browser client](../../src/api.ts)
checks the HTTP status against the error code before displaying a message.
Cancellation preserves the caller's abort reason. Queries with a rate limit or
an explicit retry delay do not retry automatically.
