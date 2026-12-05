import { describe, expect, it } from "vitest";
import { ConfigError, loadConfig } from "../src/config.ts";

describe("loadConfig", () => {
  it("applies defaults when nothing is set", () => {
    expect(loadConfig({})).toEqual({
      PORT: 8000,
      HOST: "0.0.0.0",
      LOG_LEVEL: "info",
      SHUTDOWN_TIMEOUT_MS: 8000,
    });
  });

  it("converts strings from the environment and ignores unrelated variables", () => {
    const config = loadConfig({
      PORT: "3000",
      LOG_LEVEL: "debug",
      PATH: "/usr/bin",
    });
    expect(config.PORT).toBe(3000);
    expect(config.LOG_LEVEL).toBe("debug");
    expect(config).not.toHaveProperty("PATH");
  });

  it("rejects invalid values with a message naming every bad variable", () => {
    expect(() => loadConfig({ PORT: "eighty", LOG_LEVEL: "loud" })).toThrow(
      ConfigError,
    );
    expect(() => loadConfig({ PORT: "eighty", LOG_LEVEL: "loud" })).toThrow(
      /PORT[\s\S]*LOG_LEVEL/,
    );
  });

  it("rejects an out-of-range port", () => {
    expect(() => loadConfig({ PORT: "70000" })).toThrow(/PORT/);
  });
});
