# Mission: Node.js, TypeScript & GraphQL in production

## Why

Build `api-node`, a Node.js/TypeScript service that can be swapped in for the Python Promptful API
that already runs in production, with the UI, SDK and CLI unchanged, and that adds a GraphQL API
on top. Owning a real, swappable production service end to end is how the user wants to become
fluent in Node, TypeScript and GraphQL, not via toy examples.

## Success looks like

- `api-node` runs in production next to `api/`, and the UI, SDK and CLI can point at either one
  without changes. A parity test suite proves the two behave the same.
- The user can design a GraphQL schema for the Promptful domain and explain every part of it:
  types, nullability, resolvers, errors, the N+1 problem and DataLoader.
- The user can operate the service: build the image, run migrations at deploy time, ship via CI/CD,
  shut down gracefully, expose health checks, and read structured logs and traces to debug a
  production problem.
- The user can explain the Node event loop well enough to spot and diagnose code that blocks it.

## Constraints

- Not an expert in Node, TypeScript or GraphQL: go into depth wherever a concept is new.
- Claude writes the code; lessons explain it and test recall (see NOTES.md).
- Everything about this service (spec, ADRs, lessons, references) lives in `api-node/`.
- Latest supported versions: Node LTS, the latest stable TypeScript and graphql-js.

## Out of scope

- Auth / multi-tenancy (Owner): the Python API doesn't model it either.
