# SDL-first GraphQL schema, with codegen-typed resolvers and hand-written DataLoaders

The GraphQL schema is written in `.graphql` files (SDL). GraphQL Code Generator produces the
TypeScript types for the resolvers, and N+1 queries are solved with per-request DataLoaders we
write ourselves. We chose this over code-first Pothos and its Drizzle plugin, which would plan
queries automatically, because the point of this project is to understand GraphQL. Writing the SDL
by hand and fixing N+1 ourselves keeps those concepts in plain view. The Pothos Drizzle plugin also
requires the Drizzle 1.0 release candidate, which we won't run in production.

## Consequences

SDL and resolvers can drift apart. Codegen catches type mismatches at `tsc` time, so codegen must
run in CI before the type check.
