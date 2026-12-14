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

| Boundary         | Responsibility                                                                                                                                                     |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| React → Express  | Validate for immediate feedback. Express independently runs `safeParse` on incoming data and returns a 400 for invalid input. Pass only parsed values to services. |
| PVWatts → server | Validate with a server-only provider schema. Map validated fields into the public response. See the [integration plan](api-integration.md).                        |
| Express → React  | Validate the mapped response before sending it. In the client, check the HTTP status and parse the JSON with the matching shared schema before rendering.          |

For example, a client can consume the health response with the shared module.

```ts
const response = await fetch(healthPath)
if (!response.ok) throw new Error('Health check failed')
const health = healthResponseSchema.parse(await response.json())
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
Use a [codec](https://zod.dev/codecs) only for reversible conversions. The
[PVWatts example](api-integration.md#example-mapping) deliberately drops fields.
