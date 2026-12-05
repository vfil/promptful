# Fastify 5 as the HTTP framework, with GraphQL Yoga mounted inside it

The service needs production plumbing (logging, load shedding, rate limiting, CORS, security
headers, OpenTelemetry) and must serve both a REST surface matching the Python API and a GraphQL
endpoint. We chose Fastify because all of that plumbing is first-party and maintained by the
Fastify team (pino, `@fastify/under-pressure`, `@fastify/otel`, …). We serve GraphQL with Yoga,
not Mercurius, so the GraphQL layer is not tied to Fastify and follows the GraphQL-over-HTTP spec
by default (error masking, SSE subscriptions).

## Considered Options

- **Express 5**: biggest ecosystem, but most production plumbing comes from third parties and has to be wired up by hand.
- **NestJS**: a heavy, decorator-driven framework layer that would hide the Node fundamentals this project exists to teach.
- **Hono**: built for running on many runtimes, which a Node-only, Postgres-backed service doesn't need.
- **Mercurius / Apollo Server**: Mercurius only runs on Fastify. Apollo Server was still on graphql 16, has no built-in subscriptions, and its Fastify integration is community-maintained.
