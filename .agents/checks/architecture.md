# Check: architecture

Rules lint and types can't express. Most are written in `AGENTS.md`; report where a change works around one.

## Report

- A new `TodoistApi` method that builds its own request instead of delegating to its sub-client in `src/clients/`, or an endpoint path written inline instead of in `src/consts/endpoints.ts`.
- A response returned to the caller without passing its Zod schema (the `validate…` helpers in `src/utils/validators.ts`).
- An ID put into the URL path without `IdSchema.parse` before the request: an ID argument, an ID inside an args object, or each element of an ID list. Why, and what it leaves to the server, is in the `IdSchema` JSDoc in `src/utils/validators.ts`.
- A string union not derived from an exported `as const` array, or `.nullable()` or `.optional()` chained on the array instead of the schema ("String Union Types" in `AGENTS.md`); a Zod schema that isn't exported ("Zod Schemas").
- A static import of a Node-only module (`undici`, `fs`, `node:` built-ins) in code every runtime loads. The SDK also runs in browsers, React Native and Obsidian through `customFetch`; `@todoist/sdk-core` loads undici only in Node, and `src/utils/multipart-upload.ts` loads `fs` and `path` lazily.
- A new runtime dependency in `package.json`, which every consumer installs.
- `interface` for an object shape we own, where a `type` alias would do.
- A helper that duplicates one in `src/utils/`.

## API versions

Only major API versions (`v1`, `v2`) are public. A minor version (`v1.6`, `v1.12`) can break what came before it, and it includes the breaks of every earlier minor: moving from `v1` to `v1.12` takes in the changes of `v1.1` to `v1.12`. The API picks the version per request, so the SDK moves one area at a time.

- `API_VERSION` holds a major version. Change it only to move the whole SDK to a new major, on purpose: every endpoint checked against it, a breaking-change PR title and the README "Migration Guide".
- A minor version is used through its own `get…BaseUri` in `src/consts/endpoints.ts`, with a comment giving the reason, by the methods that need it.
- Before adding one, read the changes in every minor version up to it for the endpoints that move, pin the new path in a test, and decide whether the PR title needs a `!`.
- `src/consts/endpoints.test.ts` fails on a minor version that isn't listed yet. Add it to `REVIEWED_MINOR_VERSIONS` once reviewed.

Report a minor version added without the reason comment, or without saying which breaks it brings for the endpoints that move.

## Fine

- An exception documented next to the code, with the reason, such as `getUser` and `sync`, which `TodoistApi` handles itself.
- Internal helpers in `src/utils/` that `src/utils/index.ts` does not export.
- IDs in a request body or query string without `IdSchema`: the server validates those. Path values that are not Todoist IDs (invite codes, distribution tokens, object type names) without it.
