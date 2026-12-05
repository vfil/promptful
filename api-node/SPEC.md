# api-node: spec

A Node.js/TypeScript implementation of the Promptful API. It can be swapped in for the Python
service in `api/` with no client changes (UI, SDK, CLI), and it adds a GraphQL API. It is also a
learning project: see [learn/MISSION.md](learn/MISSION.md).

Domain vocabulary (Prompt, Category, Slug, Version, Live Version, Tombstone, Role, Prompt File,
Import, Export) is defined in the root [CONTEXT.md](../CONTEXT.md) and used here exactly as
defined. Decisions with trade-offs are in [docs/adr/](docs/adr/).

Planned in a grilling session on 2026-12-05. Versions were checked against npm, nodejs.org and
official docs on that date.

---

## 1. Goals and non-goals

**Goals**

- **Swappable.** The REST surface matches the Python API exactly, quirks included
  ([ADR-0005](docs/adr/0005-rest-surface-is-bug-compatible-with-python.md)). The UI, SDK and CLI
  work against either service by changing only a base URL.
- **GraphQL.** A new GraphQL endpoint over the same domain, designed properly rather than
  translated from REST.
- **Production-grade.** Structured logs, health checks, graceful shutdown, tracing, metrics,
  migrations run as a separate step, CI, and deployment to the existing production compose stack.

**Non-goals**

- Auth, multi-tenancy, Owner (the Python API doesn't model them either).
- Changing `api/`, `ui/`, `sdk/` or `cli/`. Fixing a parity quirk is a separate decision made for
  both services together.
- Sharing data with the Python service. Each has its own database (see §3).

---

## 2. Stack

| Concern              | Choice                                                        | Version (2026-12-05)                                                          | Why                                                                                  |
| -------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Runtime              | Node.js                                                       | 26 LTS ("Lithium", Active LTS until 2027-10-20)                               | Node advises LTS for production                                                      |
| Language             | TypeScript, compiled with `tsc` to `dist/`                    | 7.0.x                                                                         | [ADR-0003](docs/adr/0003-compile-typescript-to-dist.md)                              |
| HTTP                 | Fastify                                                       | 5.x                                                                           | [ADR-0001](docs/adr/0001-fastify-with-graphql-yoga.md)                               |
| GraphQL server       | GraphQL Yoga, mounted in Fastify                              | 6.x                                                                           | ADR-0001                                                                             |
| GraphQL engine       | graphql-js                                                    | 17.1 (fall back to 16.x if GraphQL Armor doesn't work with 17; checked in M8) |                                                                                      |
| Schema approach      | SDL-first, with GraphQL Code Generator for resolver types     | codegen cli 8.x                                                               | [ADR-0002](docs/adr/0002-sdl-first-schema-with-hand-written-dataloaders.md)          |
| N+1                  | `dataloader`, one set of loaders per request                  | 2.2.x                                                                         | ADR-0002                                                                             |
| ORM / migrations     | Drizzle ORM and drizzle-kit, on the `pg` driver               | 0.45.x stable (not the 1.0 RC)                                                | [ADR-0004](docs/adr/0004-separate-database-owned-by-drizzle-migrations.md)           |
| Validation / OpenAPI | TypeBox with a Fastify type provider, plus `@fastify/swagger` |                                                                               | JSON Schema is Fastify's native format, so `/docs` and `/openapi.json` come for free |
| Tests                | Vitest                                                        | 5.x                                                                           |                                                                                      |
| Lint                 | Oxlint with `oxlint-tsgolint` (type-aware)                    | 1.9x                                                                          | typescript-eslint doesn't support TS 7 yet                                           |
| Format               | Prettier                                                      |                                                                               |                                                                                      |
| Package manager      | pnpm                                                          |                                                                               | Same as `ui/`                                                                        |

**TypeScript rules.** `erasableSyntaxOnly` and `verbatimModuleSyntax` are on: no `enum`, no
decorators, no parameter properties, no runtime `namespace`. Imports use explicit `.ts`
extensions, and `rewriteRelativeImportExtensions` rewrites them on emit. Internal aliases use `#`
subpath imports, not tsconfig `paths`. Dev runs `node --watch src/main.ts` natively; production
runs `node --enable-source-maps dist/main.js`. Codegen uses `enumsAsTypes: true`.
`module: nodenext`, `strict: true`, and `types: ["node"]` (TS 6+ no longer includes it by default).

---

## 3. Data

### Database

- A separate database on the **same Postgres instance** as the Python API: `app_node` (dev and
  production) and `app_node_test` (tests). Locally that's the instance from `api/docker-compose.yml`
  (port 5433).
- **Drizzle owns its schema** (ADR-0004). Migrations are generated with `drizzle-kit generate`,
  committed as SQL, and applied by `dist/migrate.js` using Drizzle's runtime migrator.
  `drizzle-kit` is a dev dependency only, never in the production image.
- The **first migration reproduces the final Alembic schema exactly**, because parity depends on
  the database rejecting the same writes:

**`categories`**

| Column         | Type                 | Constraints                                                                            |
| -------------- | -------------------- | -------------------------------------------------------------------------------------- |
| `id`           | uuid PK              | default `gen_random_uuid()`                                                            |
| `slug_segment` | varchar NOT NULL     | CHECK `ck_categories_slug_segment_format`: `slug_segment ~ '^[a-z0-9]+(-[a-z0-9]+)*$'` |
| `parent_id`    | uuid NULL            | FK `fk_categories_parent_id` → `categories.id`                                         |
| `path`         | varchar NOT NULL     | not unique, no index (materialized at insert, never updated)                           |
| `created_at`   | timestamptz NOT NULL | default `now()`                                                                        |

Unique index `uq_categories_slug_segment_parent_id (slug_segment, parent_id) NULLS NOT DISTINCT`
(needs PG15+).

**`prompts`** (one row per Version)

| Column        | Type                 | Constraints                                   |
| ------------- | -------------------- | --------------------------------------------- |
| `id`          | uuid PK              |                                               |
| `leaf_slug`   | varchar NOT NULL     | CHECK, same regex as above                    |
| `category_id` | uuid NOT NULL        | FK `fk_prompts_category_id` → `categories.id` |
| `version`     | int NOT NULL         | CHECK `version >= 1`                          |
| `role`        | varchar NOT NULL     | CHECK `role IN ('system','user','assistant')` |
| `text`        | text NOT NULL        |                                               |
| `is_deleted`  | bool NOT NULL        | default false                                 |
| `created_at`  | timestamptz NOT NULL | default `now()`                               |

Unique `uq_prompts_leaf_slug_category_version (leaf_slug, category_id, version)`. This is the
optimistic-concurrency guard (§4.4). As in Python, the app sets `id` (UUID v4) and `created_at`
(UTC now) itself.

### Data flow between the two services

- **Both services accept writes**, each against its own database. Data moves between them only
  through Prompt Files: Export from one, commit, Import into the other, using `cli/`'s
  `promptful-sync`.
- **Accepted trade-off:** the two databases diverge between syncs. An edit made through one
  service is invisible to clients of the other until it is exported and imported. Version ids,
  version numbers and `created_at` never correspond across the two databases, because Import
  replays only Live Versions.

---

## 4. REST contract (must match Python exactly)

The **running Python service is the source of truth**. This section summarises its behaviour as
read from the code on 2026-12-05. The parity suite (M2) captures it by running against Python,
and anything the suite observes overrides this text.

### 4.1 Endpoints

The Python app registers routers in this order: categories, `/prompt`, `/prompts`.
`/prompt/create` is matched before `/prompt/{id}`.

| Method & path                | Input                                                                       | Success                                                                                                                       | Errors                                                                                                                                                                                                 |
| ---------------------------- | --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /categories`            | none                                                                        | 200 `CategoryRead[]` ordered by `path`, no limit                                                                              | none                                                                                                                                                                                                   |
| `POST /categories`           | `{slug_segment, parent_id?: uuid \| null}`                                  | 201 `CategoryRead`                                                                                                            | 422 invalid segment · 404 `"parent category not found"` · 409 `"a category with slug_segment '<s>' already exists under the same parent"` on **any** IntegrityError                                    |
| `POST /prompt/create`        | `{leaf_slug, category_id: uuid, role: "system"\|"user"\|"assistant", text}` | 201 `PromptVersionRead`                                                                                                       | 404 `"category not found"` · 409 `"a prompt '<leaf>' already exists in this category; use POST /prompt/{id} to update it"` (the literal `{id}` is part of the text) · 409 on a concurrent insert · 422 |
| `POST /prompt/{id}`          | `{text}`                                                                    | 200 `PromptVersionRead`. Inserts version = target.version + 1 and copies `role`                                               | 404 `"no prompt version with that id"` · 409 `"this version is no longer the current version; re-read it and retry"` · 409 concurrent · 422 (including a non-UUID id)                                  |
| `DELETE /prompt/{id}`        | none                                                                        | 200 the new Tombstone (`is_deleted: true`, `text: ""`, `role` copied)                                                         | same as update                                                                                                                                                                                         |
| `GET /prompt/{id}`           | none                                                                        | 200 any row, Tombstones included                                                                                              | 404 · 422                                                                                                                                                                                              |
| `GET /prompt?slug=&version=` | `slug` required. `version` optional, int ≥ 1                                | 200                                                                                                                           | 422 if slug is missing or version < 1 · 404 `"no such slug/version"` when the slug doesn't parse, the Category Path is unknown, or the pinned version is missing · 404 `"slug has no live version"`    |
| `GET /prompts`               | none                                                                        | 200 `PromptSummary[]`, Live Versions only, ordered by the whole slug string, **`LIMIT 500`**                                  | none                                                                                                                                                                                                   |
| `POST /prompts/batch`        | `{slugs: string[]}`, 1–500 items                                            | 200 `[{slug, prompt: PromptVersionRead \| null}]` in request order. Duplicates repeat, and each input slug is echoed verbatim | 422                                                                                                                                                                                                    |

**Response shapes**

- `CategoryRead`: `{id, slug_segment, parent_id | null, path, created_at}`
- `PromptVersionRead`: `{id, slug, leaf_slug, category_id, version, role, text, is_deleted, created_at}`
  where `slug = category.path + "/" + leaf_slug`
- `PromptSummary`: `{id, slug, leaf_slug, category_id, version, created_at}` (no `text`, `role` or `is_deleted`)

**Shared rules**

- Slug Segment and Leaf Slug regex: `^[a-z0-9]+(-[a-z0-9]+)*$`, with **Python `re.match`
  semantics** (see quirk Q1).
- Unknown fields in request bodies are ignored. For example, `role` sent on update is dropped.
- No string has a length limit.
- **Slug parsing** for `GET /prompt`: split on the last `/`. If there is no `/`, or the only one is
  at index 0, the slug doesn't parse. Slugs are never regex-validated on read.
- **Text validation:** `text` must parse as a Jinja2 template (Jinja2 3.1.6 defaults, no
  extensions, never rendered). See §4.3.

### 4.2 Error bodies

- `HTTPException`-style errors: `{"detail": "<string>"}`.
- Validation errors: **422** with pydantic v2's shape, which the UI parses
  (`ui/components/prompt-form.tsx:55-85` reads `loc[1]` and strips the `"Value error, "` prefix):
  ```json
  {"detail": [{"type": "...", "loc": ["body", "text"], "msg": "...", "input": ..., "ctx": {...}}]}
  ```
  - Custom validators: `type: "value_error"`, `msg: "Value error, <message>"`, `ctx: {"error": {}}`.
  - Missing body: `{"type": "missing", "loc": ["body"], "msg": "Field required", "input": null}`.
  - Built-in types seen so far: `missing`, `uuid_parsing`, `literal_error`, `too_short`. The
    parity suite pins the full set, including what a bad `version` query parameter returns.
- Framework defaults: an unknown route gives 404 `{"detail":"Not Found"}`, a wrong method gives
  405 `{"detail":"Method Not Allowed"}`, and a trailing slash (`/prompts/`) gives a **307**
  redirect to the path without it.
- An unhandled exception gives a **plain-text** 500 `Internal Server Error`. Fastify's default is
  a JSON body, so it must be overridden.

### 4.3 Jinja2 validation

- Validation uses a TypeScript port of Jinja2 3.1.6's `lexer.py` and `parser.py`, parsing only
  ([ADR-0006](docs/adr/0006-port-jinja2-parser-to-typescript.md)).
- The 422 `msg` is `Value error, text is not a valid Jinja2 template: <jinja message>`. The prefix
  must match exactly; the Jinja message suffix is matched on a best-effort basis.
- **Must pass:** `""`, `{{ x|nofilter }}`. **Must fail:** `{% foo %}`, `{% trans %}`, `{# c`,
  `{{ x }`, `Hi {{ name`, `{% for x in y %}`.
- A **differential fuzz test** in CI uses pinned CPython `jinja2==3.1.6` as the reference. Any
  accept/reject disagreement fails the build. The initial 97-case corpus comes from the planning
  research.

### 4.4 Behaviour

- **Versions are append-only.** Create, update and delete each insert exactly one row. Create uses
  `MAX(version) + 1`, or 1 if there are no rows. Re-creating a Tombstoned Prompt continues the
  counter.
- **Live Version:** the row at the highest version, provided it isn't a Tombstone. There is no
  fallback to an earlier row.
- **Optimistic concurrency** ([root ADR-0003](../docs/adr/0003-no-put-optimistic-concurrency-via-id.md)):
  `{id}` must be the id of the row at the highest version. There is no row lock. The unique
  constraint does the compare-and-set: whichever of two racing writers loses gets an
  IntegrityError, which becomes a 409. One transaction per request.
- **Role** is set at create and copied on update and delete.
- **Categories** have no rename, move or delete endpoint.

### 4.5 Parity quirks (reproduce, don't fix)

| #   | Quirk                                                                                                                                                                                                                                                                                                                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Q1  | Python's `$` also matches before a final `\n`, so `"sales\n"` passes validation. The Postgres CHECK then rejects it, and the error comes back as **409**: for a prompt as the "concurrent write" conflict, for a category as "already exists". A JS regex would return 422. Emulate it with `^[a-z0-9]+(-[a-z0-9]+)*\n?$` (or `(?=\n?$)`). |
| Q2  | `DELETE` on a Tombstone's id succeeds and appends a **second** Tombstone. `POST /prompt/{tombstone id}` brings the Prompt back. (The live check tests only "is it the max version", not `is_deleted`.)                                                                                                                                     |
| Q3  | Role can change when a Prompt is deleted and then re-created, because create takes `role` from the request body.                                                                                                                                                                                                                           |
| Q4  | Any IntegrityError on `POST /categories` is reported as "already exists".                                                                                                                                                                                                                                                                  |
| Q5  | `GET` and `DELETE /prompt/create` return 422 `uuid_parsing`, not 404 or 405.                                                                                                                                                                                                                                                               |
| Q6  | `GET /prompt?slug=` has two different 404 messages (§4.1).                                                                                                                                                                                                                                                                                 |
| Q7  | `GET /prompts` orders by the whole `path \|\| '/' \|\| leaf_slug` string under the database collation, and **silently stops at 500 rows**.                                                                                                                                                                                                 |
| Q8  | `POST /prompts/batch` accepts any strings (`""`, malformed slugs) and returns `prompt: null` for them.                                                                                                                                                                                                                                     |
| Q9  | Tombstone rows store `text = ""` and are returned by `GET /prompt/{id}` and by `?version=` pins.                                                                                                                                                                                                                                           |
| Q10 | An out-of-range `version` (above int4) or a NUL byte in `text` reaches Postgres and produces a plain-text 500.                                                                                                                                                                                                                             |
| Q11 | The trailing-slash 307 redirect (§4.2).                                                                                                                                                                                                                                                                                                    |
| Q12 | Timestamp format: ISO-8601 UTC, as pydantic serializes it (believed to be `Z` with microseconds, and no fraction when it is zero). **M2 confirms the exact format against the running service.**                                                                                                                                           |

---

## 5. Runtime contract

Identical to Python where Python defines it; everything new is purely additive.

- **Port** 8000 in the container, bound to `0.0.0.0`.
- **CORS:** only the hardcoded origin `http://localhost:3001`, all methods, all headers, no
  credentials (as in Python).
- **Environment variables**, the same names as Python, plus `.env` loading
  (`--env-file-if-exists`). All are validated at startup with TypeBox, and a bad value exits
  non-zero with a readable message:

  | Variable                           | Default       | Notes                                                                                            |
  | ---------------------------------- | ------------- | ------------------------------------------------------------------------------------------------ |
  | `POSTGRES_USER`                    | `postgres`    |                                                                                                  |
  | `POSTGRES_PASSWORD`                | `ply_example` | URL-encoded when the connection string is built (Python doesn't do this; it's a safe difference) |
  | `POSTGRES_HOST`                    | `localhost`   |                                                                                                  |
  | `POSTGRES_PORT`                    | `5433`        |                                                                                                  |
  | `POSTGRES_DB`                      | `app_node`    |                                                                                                  |
  | `DB_POOL_SIZE` + `DB_MAX_OVERFLOW` | 20 + 10       | `pg` has a single `max`: we use `DB_POOL_SIZE + DB_MAX_OVERFLOW`                                 |
  | `PORT`                             | `8000`        | new                                                                                              |
  | `LOG_LEVEL`                        | `info`        | new                                                                                              |

- **Additive endpoints:**
  - `/docs` and `/openapi.json`: the Python Docker HEALTHCHECK curls `/docs`, so it has to exist.
  - `/healthz` (liveness: the process is up, no database check).
  - `/readyz` (readiness: `SELECT 1` against the pool; returns 503 while shutting down).
  - `/graphql`.
  - `/metrics` (Prometheus format).
- **Graceful shutdown** on SIGTERM and SIGINT:
  1. Flip readiness to 503.
  2. Stop accepting connections and let in-flight requests finish. Responses sent while
     closing carry `Connection: close`, or a busy keep-alive socket would keep `close()`
     waiting for the 72 s keep-alive timeout (found in M0).
  3. Close the `pg` pool.
  4. Exit 0.

  A hard timeout below compose's `stop_grace_period` forces exit 1 if draining hangs.

- **Logs:** pino JSON to stdout. Every line carries a request id, plus a trace id once tracing
  exists (M9). The password and any `authorization` header are redacted.
- **Docker image:**
  - Multi-stage: build with pnpm and `tsc`, then copy `dist/` and production dependencies only
    into a slim Node 26 runtime image.
  - Runs as the non-root `node` user.
  - Node runs as PID 1 and receives SIGTERM directly: exec-form `CMD`, and the base image's
    entrypoint `exec`s it. The app installs its own signal handlers and spawns no child
    processes, so no `tini` is needed.
  - Includes a HEALTHCHECK.
  - The same image also runs `node dist/migrate.js`.

---

## 6. GraphQL (draft, finalised in M6–M7)

- **Endpoint:** `POST /graphql` (plus GET for queries only), served by Yoga with GraphiQL in dev.
- **Naming:** field names follow CONTEXT.md vocabulary, not column names (`isTombstone`, not
  `is_deleted`). A **Prompt is addressed by its Slug.**
- **Errors:** expected domain outcomes are union members
  ([ADR-0007](docs/adr/0007-graphql-domain-errors-are-result-unions.md)). Unexpected failures go
  to `errors[]`, which Yoga masks.
- **Quirks:** the GraphQL surface does **not** inherit the REST parity quirks (ADR-0005).
- **Pagination:** Relay cursor connections for every list.

```graphql
enum Role {
  SYSTEM
  USER
  ASSISTANT
}

type Category {
  id: ID!
  slugSegment: String!
  path: String!
  parent: Category
  children(first: Int, after: String): CategoryConnection!
  prompts(first: Int, after: String): PromptConnection!
  createdAt: DateTime!
}

type Prompt {
  slug: String!
  leafSlug: String!
  role: Role! # role of the highest Version (see quirk Q3)
  category: Category!
  liveVersion: PromptVersion # null when Tombstoned: the Prompt still exists
  versions(first: Int, after: String): PromptVersionConnection!
}

type PromptVersion {
  id: ID!
  prompt: Prompt!
  version: Int!
  text: String!
  isTombstone: Boolean!
  createdAt: DateTime!
}

type Query {
  category(path: String!): Category
  categories(first: Int, after: String): CategoryConnection!
  prompt(slug: String!): Prompt
  prompts(first: Int, after: String): PromptConnection! # Prompts with a Live Version
  promptVersion(id: ID!): PromptVersion
}

type Mutation {
  createCategory(input: CreateCategoryInput!): CreateCategoryResult!
  createPrompt(input: CreatePromptInput!): CreatePromptResult!
  updatePrompt(input: UpdatePromptInput!): UpdatePromptResult! # { versionId, text }
  deletePrompt(input: DeletePromptInput!): DeletePromptResult! # { versionId }
}

union UpdatePromptResult =
  | PromptVersion
  | VersionConflict
  | PromptVersionNotFound
  | InvalidTemplate
# … the other result unions follow the same pattern
```

**Open until M7:**

- What `deletePrompt` on a Tombstone returns in GraphQL (REST appends a second Tombstone, Q2).
- How REST quirks and GraphQL's stricter rules share one domain layer.

---

## 7. Quality gates (CI: `.github/workflows/api-node.yml`)

The workflow runs on changes to `api-node/**` (and to `api/**` for the parity job). It's the only
`api-node` file that lives outside `api-node/`, because GitHub only reads workflows from that
folder. Steps:

1. `pnpm install --frozen-lockfile`
2. GraphQL codegen, then fail if the generated files changed
3. `tsc --noEmit`, then `oxlint --type-aware`, then a Prettier check
4. Postgres 16 service: apply Drizzle migrations to `app_node_test`
5. Vitest unit and integration tests (Fastify `app.inject()` against `app_node_test`)
6. Jinja2 differential fuzz test against pinned CPython `jinja2==3.1.6`
7. **Parity suite**, run against the Python service (from `api/`, Alembic-migrated `app_test`)
   and against the Node service (built `dist/`). Both runs must pass.
8. `docker build`

The **parity suite** lives in `test/parity/`. It's a Vitest suite that sends real HTTP requests to
`PARITY_BASE_URL` and asserts status codes and bodies; ids and timestamps are normalised before
comparing. It uses one set of expectations for both services. It's written in M2 and must pass
against Python before any REST code exists.

---

## 8. Milestones

Each milestone ends with something that runs and passes CI. **Claude writes the code.** After
each milestone, Claude writes 1–2 short lessons in `learn/lessons/` that explain what was built
and end with recall quizzes, plus reference sheets in `learn/reference/` (see
[learn/NOTES.md](learn/NOTES.md)).

| #          | Milestone                                                                                                                                                                                                                                                                                                                            | Done when                                                                                                                                                   | Lesson topics                                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **M0**     | Skeleton: pnpm, tsconfig, Fastify app factory, pino, TypeBox env config, `/healthz` and `/readyz`, graceful shutdown, Dockerfile, CI skeleton (install, typecheck, lint, test, docker build)                                                                                                                                         | `docker run` serves `/healthz`. SIGTERM drains and exits 0. CI is green                                                                                     | ES modules and `nodenext` · how a Node process runs (event loop intro, signals) · Fastify plugins compared with FastAPI dependencies |
| **M1**     | Drizzle schema (§3), the first migration reproducing Alembic, `migrate.ts`, a `pg` pool with shutdown hook                                                                                                                                                                                                                           | Migrations apply to `app_node` and `app_node_test`. A test asserts every constraint from §3 exists                                                          | Drizzle compared with SQLAlchemy Core · the migration lifecycle (generate, review, apply) · connection pools                         |
| **M2**     | Parity suite covering every row in §4.1, §4.2 and §4.5. Python is run by CI and locally                                                                                                                                                                                                                                              | The suite passes against Python, and Q12 is confirmed                                                                                                       | Promises, async/await and floating promises · black-box contract testing with Vitest                                                 |
| **M3**     | REST: `GET` and `POST /categories`, the pydantic error formatter, 404/405/307/500 behaviour, `/docs`                                                                                                                                                                                                                                 | The parity suite's category, error and routing cases pass against Node                                                                                      | Fastify routing, hooks and error handlers · TypeBox and type providers (types from schemas)                                          |
| **M4**     | Jinja2 lexer and parser port, plus the differential fuzz test with CPython in CI                                                                                                                                                                                                                                                     | All 97 seed cases and the fuzz run agree with Jinja2 3.1.6                                                                                                  | How lexers and parsers work · differential and property-based testing                                                                |
| **M5**     | REST: every `/prompt` and `/prompts` endpoint, with all quirks Q1–Q12                                                                                                                                                                                                                                                                | **The full parity suite passes against Node.** The UI, SDK and CLI work against it locally                                                                  | Transactions, unique constraints as compare-and-set, races · emulating Python regex semantics                                        |
| **M6**     | GraphQL: Yoga mounted in Fastify, SDL in `src/graphql/schema/`, codegen, queries (§6)                                                                                                                                                                                                                                                | GraphiQL can browse categories, prompts and versions. Integration tests over `/graphql`                                                                     | GraphQL fundamentals: SDL, types, nullability, resolvers, execution · codegen and typed resolvers                                    |
| **M7**     | GraphQL: mutations with result unions, per-request DataLoaders, Relay connections                                                                                                                                                                                                                                                    | A test with query logging proves no N+1 on nested `prompts → category → …`. Conflicts come back as `VersionConflict`                                        | Unions, fragments and `__typename` · the N+1 problem and DataLoader · cursor pagination                                              |
| **M8**     | GraphQL hardening: depth and cost limits (GraphQL Armor; confirm it works with graphql 17, otherwise pin 16), persisted operations, CSRF prevention, error masking, disable introspection in production                                                                                                                              | Abusive queries are rejected with clear errors, and tests cover each limit                                                                                  | Why GraphQL needs its own security · persisted operations                                                                            |
| **M9**     | Production hardening: OpenTelemetry (`@fastify/otel`, pg instrumentation, Yoga OTel plugin), `/metrics` (event-loop lag, heap, GC, RED per route), `@fastify/under-pressure`, a local Grafana stack in `api-node/docker-compose.yml`, a load test. **Decide the production observability backend** (self-hosted or hosted free tier) | A trace shows HTTP → GraphQL resolver → SQL spans. The load test report shows p99 and event-loop lag. A deliberately blocking route shows up in the metrics | The event loop in depth: blocking, lag, libuv threadpool · tracing, metrics and logs and when to use each · load testing             |
| **M10**    | Deploy: CI pushes `ghcr.io/…/api-node:<git-sha>`. The production compose stack gains `api-node-migrate` (one-shot) and `api-node` (`depends_on: service_completed_successfully`). Run Import into `app_node`. Deploys are manual at first                                                                                            | Production `api-node` serves the parity suite's read checks. Rollback by pinning the previous SHA has been rehearsed                                        | Container images and registries · zero-downtime and rollback on compose · secrets on the host                                        |
| **M11**    | Decide which implementation to keep, based on what running both showed                                                                                                                                                                                                                                                               | A written decision (ADR)                                                                                                                                    | n/a                                                                                                                                  |
| _Optional_ | Pothos with plugin-drizzle compared with SDL-first · the Drizzle 1.0 upgrade once it's stable                                                                                                                                                                                                                                        |                                                                                                                                                             |                                                                                                                                      |

---

## 9. Deferred decisions

| Decision                                                                                        | Decided in     |
| ----------------------------------------------------------------------------------------------- | -------------- |
| Production observability backend (self-hosted in compose, or a hosted free tier)                | M9             |
| GraphQL `deletePrompt` on a Tombstone; how REST quirks and GraphQL rules share the domain layer | M7             |
| graphql 17 or 16 (depends on GraphQL Armor compatibility)                                       | M8             |
| Automating deploys (a GitHub Actions job over SSH)                                              | after M10      |
| Switching to typescript-eslint once it supports TS 7.1                                          | when available |
