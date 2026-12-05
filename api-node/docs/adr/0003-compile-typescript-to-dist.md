# Compile TypeScript to `dist/` with `tsc` and run JavaScript in production

The production image runs JavaScript that `tsc` compiled into `dist/`, not `.ts` files directly.
Node 26 can run TypeScript natively by stripping the types, but only for _erasable_ syntax: no
enums, decorators, parameter properties or runtime namespaces. Compiling keeps every TypeScript
feature and decorator-based library available, at the cost of a build stage in the Dockerfile and
source maps for readable stack traces.

## Considered Options

- **Run `.ts` natively (`node src/main.ts`), with no build step**: one less moving part, but it
  limits us to erasable syntax for good.
