import { afterEach, describe, expect, it } from "vitest";
import { buildApp, type App } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { createLifecycle } from "../src/lifecycle.ts";

const config = loadConfig({ LOG_LEVEL: "silent" });
let app: App | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

describe("health endpoints", () => {
  it("GET /healthz is 200 while the process is alive", async () => {
    app = await buildApp(config);
    const response = await app.inject({ method: "GET", url: "/healthz" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: "ok" });
  });

  it("GET /readyz is 200 before shutdown and 503 after it begins", async () => {
    const lifecycle = createLifecycle();
    app = await buildApp(config, lifecycle);

    const before = await app.inject({ method: "GET", url: "/readyz" });
    expect(before.statusCode).toBe(200);
    expect(before.json()).toEqual({ status: "ready" });

    lifecycle.beginShutdown();
    const after = await app.inject({ method: "GET", url: "/readyz" });
    expect(after.statusCode).toBe(503);
    expect(after.json()).toEqual({ status: "shutting_down" });
  });
});
