import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";

describe("graceful shutdown", () => {
  it("app.close() waits for an in-flight request to finish", async () => {
    const app = await buildApp(loadConfig({ LOG_LEVEL: "silent" }));
    const { promise: release, resolve: finishRequest } =
      Promise.withResolvers<void>();
    app.get("/slow", async () => {
      await release;
      return { done: true };
    });
    const address = await app.listen({ port: 0, host: "127.0.0.1" });

    const inFlight = fetch(`${address}/slow`);
    // Give the request time to reach the handler before we start closing.
    await new Promise((resolve) => setTimeout(resolve, 50));

    let closed = false;
    const closing = app.close().then(() => {
      closed = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(closed).toBe(false); // still draining: the request hasn't finished

    finishRequest();
    const response = await inFlight;
    expect(response.status).toBe(200);
    // Without this the client keeps the socket open and close() hangs (see src/app.ts).
    expect(response.headers.get("connection")).toBe("close");
    expect(await response.json()).toEqual({ done: true });
    await closing;
    expect(closed).toBe(true);
  });

  it("the real process exits 0 on SIGTERM", async () => {
    const child = spawn(process.execPath, ["src/main.ts"], {
      env: { ...process.env, PORT: "0", HOST: "127.0.0.1", LOG_LEVEL: "info" },
      stdio: ["ignore", "pipe", "inherit"],
    });
    const logs: Array<{ msg?: string }> = [];
    const lines = createInterface({ input: child.stdout });
    const listening = new Promise<string>((resolve) => {
      lines.on("line", (line) => {
        const entry = parseLogLine(line);
        logs.push(entry);
        const match = /Server listening at (\S+)/.exec(entry.msg ?? "");
        if (match?.[1]) resolve(match[1]);
      });
    });

    // If the process dies before it listens (bad config, port in use), fail with that, not a timeout.
    const exited = new Promise<number | null>((resolve) =>
      child.once("exit", (code) => resolve(code)),
    );
    const diedEarly = exited.then((code) => {
      throw new Error(
        `server exited with code ${String(code)} before listening`,
      );
    });
    const address = await Promise.race([listening, diedEarly]);
    expect((await fetch(`${address}/healthz`)).status).toBe(200);

    child.kill("SIGTERM");
    expect(await exited).toBe(0);
    expect(logs.map((entry) => entry.msg)).toContain("shutdown complete");
  });
});

/** pino writes one JSON object per line; we only need its `msg`. */
function parseLogLine(line: string): { msg?: string } {
  const value: unknown = JSON.parse(line);
  if (typeof value === "object" && value !== null && "msg" in value) {
    return typeof value.msg === "string" ? { msg: value.msg } : {};
  }
  return {};
}
