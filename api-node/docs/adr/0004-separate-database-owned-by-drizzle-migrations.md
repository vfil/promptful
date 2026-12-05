# `api-node` gets its own database, owned by Drizzle migrations

`api-node` uses its own database (e.g. `promptful_node`) on the same Postgres instance as the
Python API, and Drizzle migrations in `api-node/` own that database's schema. The two databases
hold duplicated data, which is acceptable until one implementation is kept. The git-tracked
Prompt Files are the shared source of truth, and the production project fills either database
through the CLI's Import ([root ADR-0009](../../../docs/adr/0009-local-sync-via-git-tracked-prompt-files.md)).
This keeps the full migration lifecycle (generate, review, apply at deploy) inside the Node
project, and it means neither service can break the other's schema.

## Consequences

- The initial Drizzle migration reproduces the final Alembic schema (CHECKs, foreign keys, the
  `NULLS NOT DISTINCT` unique index), so both services hit the same constraint behaviour that
  parity depends on (ADR-0005).
- Version history isn't shared. Import replays only Live Versions, so Version ids, version
  numbers and `created_at` differ between the two databases.

## Considered Options

- **Share the Python API's database, with Alembic as the only schema owner**: proposed during
  planning and rejected. Swapping wouldn't need Import, but `api-node` would never own its
  migrations, and the two services would be coupled through one schema.
