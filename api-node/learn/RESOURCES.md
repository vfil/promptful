# Node.js, TypeScript & GraphQL in production: Resources

Gathered during planning (2026-12-05). Every entry was checked against the live source on that date.

## Knowledge

### Node.js

- [Node.js release schedule and previous releases](https://nodejs.org/en/about/previous-releases)
  Which version is LTS, when each line reaches end of life, and the new one-major-per-year model. Use for: choosing and upgrading Node versions.
- [Node.js docs: Modules: TypeScript](https://nodejs.org/api/typescript.html)
  Running TypeScript natively by stripping types: what's supported, what isn't, and the recommended tsconfig. Use for: dev-time `node --watch src/main.ts` and erasable-syntax rules.
- [Node.js Best Practices (goldbergyoni/nodebestpractices)](https://github.com/goldbergyoni/nodebestpractices)
  The most widely cited community checklist for production Node: structure, errors, config, logging, graceful shutdown, security. Use for: the production-hardening milestones and lesson checklists. Its [framework-selection guide](https://github.com/goldbergyoni/nodebestpractices/blob/master/sections/projectstructre/choose-framework.md) informed ADR-0001.
- [Red Hat / IBM Node.js reference architecture](https://github.com/nodeshift/nodejs-reference-architecture)
  How two large organisations run Node in production: health checks, metrics, logging. Use for: a second opinion on operational practice. Some version advice is out of date (it still says Express 4).

### TypeScript

- [Announcing TypeScript 7.0](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)
  The native Go compiler: what changed, the missing programmatic API, and running TS 6 alongside. Use for: toolchain compatibility questions.
- [Announcing TypeScript 6.0](https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/)
  The bridge release: new defaults (`strict`, `types: []`, …) and deprecations that 7.0 turns into hard errors. Use for: understanding tsconfig defaults.
- [TypeScript 5.8 release notes: `--erasableSyntaxOnly`](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-8.html)
  Why enums, parameter properties and runtime namespaces are discouraged in Node-first code. Use for: the "TypeScript style" lesson.
- [TypeScript Handbook](https://www.typescriptlang.org/docs/handbook/)
  The official language guide. Use for: any TypeScript language feature. Its [Enums page, "Objects vs Enums"](https://www.typescriptlang.org/docs/handbook/enums.html) covers `as const`.

### Fastify

- [Fastify documentation](https://fastify.dev/docs/latest/)
  Primary source for routing, hooks, plugins and encapsulation, logging, and [TypeScript type providers](https://fastify.dev/docs/latest/Reference/TypeScript/). Use for: M0, M3, M5.
- [Fastify LTS policy](https://fastify.dev/docs/latest/Reference/LTS/)
  Which major is supported, and for how long.
- [@fastify/otel](https://github.com/fastify/otel)
  The official OpenTelemetry instrumentation for Fastify. Use for: M9.

### GraphQL

- [GraphQL specification (latest edition)](https://spec.graphql.org/)
  The language and execution rules themselves. Use for: settling "what does GraphQL actually guarantee" questions.
- [GraphQL-over-HTTP specification, September 2026](https://http-spec.graphql.org/September2026/)
  Status codes, media types, GET vs POST. Use for: M6 and M8, and anything about HTTP semantics of `/graphql`.
- [graphql.org: Learn](https://graphql.org/learn/)
  The official introduction: queries, schema, validation, execution, best practices. Use for: first contact with each GraphQL concept.
- [graphql-js v16 → v17 upgrade guide](https://www.graphql-js.org/upgrade-guides/v16-v17/)
  What changed in the reference implementation we run. Use for: API differences from older tutorials.
- [GraphQL Yoga docs](https://the-guild.dev/graphql/yoga-server/docs)
  The server we use: [Fastify integration](https://the-guild.dev/graphql/yoga-server/docs/integrations/integration-with-fastify), [error masking](https://the-guild.dev/graphql/yoga-server/docs/features/error-masking), [production checklist](https://the-guild.dev/graphql/yoga-server/docs/prepare-for-production).
- [GraphQL Code Generator: typescript plugin](https://the-guild.dev/graphql/codegen/plugins/typescript/typescript)
  Generating resolver types from SDL. Note `enumsAsTypes`. Use for: M6.
- [graphql/dataloader](https://github.com/graphql/dataloader)
  The batching and caching utility, with a README that explains the N+1 problem well. Use for: M7.

### Data

- [Drizzle ORM docs](https://orm.drizzle.team/docs/overview)
  Schema declaration, query builder, [migrations](https://orm.drizzle.team/docs/migrations), and [PostgreSQL setup](https://orm.drizzle.team/docs/get-started-postgresql). Use for: M1, M5. Check the [v1 upgrade guide](https://orm.drizzle.team/docs/upgrade-v1) before the 1.0 upgrade.
- [Jinja2 3.1.6 source: lexer.py](https://github.com/pallets/jinja/blob/3.1.6/src/jinja2/lexer.py) and [parser.py](https://github.com/pallets/jinja/blob/3.1.6/src/jinja2/parser.py)
  What we're porting in M4 (ADR-0006).

### Tooling

- [Oxlint type-aware linting](https://oxc.rs/docs/guide/usage/linter/type-aware)
  Type-aware rules such as `no-floating-promises`, running on TS 7. Use for: lint setup and rule questions.
- [Vitest docs](https://vitest.dev/)
  The test runner. Use for: M0 onward.
- [fastify/benchmarks](https://github.com/fastify/benchmarks)
  Hello-world throughput across frameworks. Run by Fastify itself and illustrative only. Use for: framework performance context, never as a performance target.

## Wisdom (Communities)

None verified yet; see Gaps.

## Gaps

- **Communities.** None researched yet. Before M2, find and verify high-signal, moderated places
  to ask Node, Fastify and GraphQL questions (official Discords or forums for Fastify, The Guild /
  Yoga and the GraphQL Foundation, and Node-focused subreddits), then add them here with notes.
- **A primary source on the event loop** for the M0 and M9 lessons (Node's own guides on the event
  loop and on not blocking it are the likely candidates; check that they're current).
- **Production observability backends**: free-tier limits and memory needs, to be researched in M9.
