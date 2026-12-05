import { buildApp } from "./app.ts";
import { ConfigError, loadConfig, type Config } from "./config.ts";
import { createLifecycle } from "./lifecycle.ts";

/**
 * The process entry point: the only file that touches `process` signals and exit codes.
 * Everything else is a plain function that tests can call.
 */

let config: Config;
try {
  config = loadConfig();
} catch (error) {
  if (error instanceof ConfigError) {
    // No logger yet: we don't even have a valid LOG_LEVEL. Fail loudly and early.
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}

const lifecycle = createLifecycle();
const app = await buildApp(config, lifecycle);

// A programmer error escaped every handler. State may be corrupt: log it, then crash and let
// the orchestrator restart us. Never "carry on" after this.
process.on("uncaughtException", (error) => {
  app.log.fatal({ err: error }, "uncaught exception, exiting");
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  app.log.fatal({ err: reason }, "unhandled promise rejection, exiting");
  process.exit(1);
});

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (lifecycle.shuttingDown) {
    app.log.warn({ signal }, "second signal during shutdown, exiting now");
    process.exit(1);
  }
  lifecycle.beginShutdown();
  app.log.info({ signal }, "shutdown started: draining in-flight requests");

  // If draining hangs (a stuck request, a leaked connection), give up before the
  // orchestrator's SIGKILL does it for us without a log line.
  // `unref()`: this timer alone must not keep the process alive.
  setTimeout(() => {
    app.log.error(
      { timeoutMs: config.SHUTDOWN_TIMEOUT_MS },
      "graceful shutdown timed out",
    );
    process.exit(1);
  }, config.SHUTDOWN_TIMEOUT_MS).unref();

  try {
    // Stops accepting connections, waits for in-flight requests, then runs onClose hooks
    // (from M1: closing the Postgres pool).
    await app.close();
    app.log.info("shutdown complete");
  } catch (error) {
    app.log.error({ err: error }, "error during shutdown");
    process.exitCode = 1;
  }
  // No process.exit() here: with the server closed, the event loop runs out of work and
  // Node exits on its own with process.exitCode (0 unless set above).
}

process.on("SIGTERM", (signal) => void shutdown(signal));
process.on("SIGINT", (signal) => void shutdown(signal));

try {
  await app.listen({ port: config.PORT, host: config.HOST });
} catch (error) {
  app.log.fatal({ err: error }, "failed to start listening");
  process.exit(1);
}
