# GraphQL mutations return expected failures as union members, not as `errors[]`

Expected domain outcomes, such as a version conflict ([root ADR-0003](../../../docs/adr/0003-no-put-optimistic-concurrency-via-id.md)), a missing
prompt or an invalid template, are part of the schema: e.g. `updatePrompt` returns `PromptVersion
| VersionConflict | PromptNotFound | InvalidTemplate`. The type system then forces clients to
handle them. Only unexpected failures go to the top-level `errors[]`, and Yoga hides their
internal details from clients.

## Considered Options

- **Everything in `errors[]` with an `extensions.code`** (the Apollo convention): simpler schema,
  but clients learn which errors exist only from the docs, not from the types.
