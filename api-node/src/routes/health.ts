import type { FastifyPluginAsyncTypebox } from "@fastify/type-provider-typebox";
import { Type } from "typebox";
import type { Lifecycle } from "../lifecycle.ts";

export interface HealthRoutesOptions {
  lifecycle: Lifecycle;
}

const Status = <S extends string>(status: S) =>
  Type.Object({ status: Type.Literal(status) });

/**
 * Liveness vs readiness:
 * - `/healthz` answers "is the process alive?" Failing it means "restart me". It never checks
 *   dependencies: a database outage must not make the orchestrator restart every replica.
 * - `/readyz` answers "should I receive traffic right now?" It turns 503 once shutdown begins
 *   (and from M1 on, when the database is unreachable).
 */
export const healthRoutes: FastifyPluginAsyncTypebox<
  HealthRoutesOptions
> = async (app, { lifecycle }) => {
  // Probes hit these every few seconds; only log them when something goes wrong.
  const logLevel = "warn";

  app.get(
    "/healthz",
    { logLevel, schema: { response: { 200: Status("ok") } } },
    async () => ({ status: "ok" as const }),
  );

  app.get(
    "/readyz",
    {
      logLevel,
      schema: {
        response: { 200: Status("ready"), 503: Status("shutting_down") },
      },
    },
    async (_request, reply) => {
      if (lifecycle.shuttingDown) {
        return reply.code(503).send({ status: "shutting_down" });
      }
      return { status: "ready" as const };
    },
  );
};
