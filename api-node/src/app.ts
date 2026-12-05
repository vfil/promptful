import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import type { TypeBoxTypeProvider } from "@fastify/type-provider-typebox";
import type { Config } from "./config.ts";
import { createLifecycle, type Lifecycle } from "./lifecycle.ts";
import { healthRoutes } from "./routes/health.ts";

/**
 * Builds the Fastify app without starting it. Tests call this and use `app.inject()`
 * (no network); `main.ts` calls it and then `listen()`s.
 */
export async function buildApp(
  config: Config,
  lifecycle: Lifecycle = createLifecycle(),
) {
  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      // Never let credentials reach the logs, even if a future log line includes them.
      redact: [
        "req.headers.authorization",
        "req.headers.cookie",
        "*.password",
        "*.POSTGRES_PASSWORD",
      ],
    },
    // Unique across replicas and restarts, unlike Fastify's default counter ("req-1", "req-2", ...).
    genReqId: () => randomUUID(),
  }).withTypeProvider<TypeBoxTypeProvider>();

  // Graceful shutdown, part 1: a keep-alive connection that was busy when close() began would
  // otherwise stay open after its response (until keepAliveTimeout, 72s), so close() would
  // never finish within SHUTDOWN_TIMEOUT_MS. Once closing, tell every client "this connection
  // ends after this response". Registered on the root instance so it applies to every route.
  let closing = false;
  app.addHook("preClose", async () => {
    closing = true;
  });
  app.addHook("onSend", async (_request, reply) => {
    if (closing) reply.header("connection", "close");
  });

  await app.register(healthRoutes, { lifecycle });

  return app;
}

export type App = Awaited<ReturnType<typeof buildApp>>;
