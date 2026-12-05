import { Type, type Static } from "typebox";
import { Value } from "typebox/value";

/**
 * Every setting the process reads from its environment, validated once at startup.
 * The Node equivalent of `api/app/core/config.py` (pydantic-settings).
 *
 * Environment variables are always strings, so `Convert` turns "8000" into 8000
 * before `Check` validates it. Database settings arrive in M1.
 */
export const ConfigSchema = Type.Object({
  PORT: Type.Integer({ minimum: 0, maximum: 65535, default: 8000 }),
  HOST: Type.String({ minLength: 1, default: "0.0.0.0" }),
  LOG_LEVEL: Type.Union(
    [
      Type.Literal("fatal"),
      Type.Literal("error"),
      Type.Literal("warn"),
      Type.Literal("info"),
      Type.Literal("debug"),
      Type.Literal("trace"),
      Type.Literal("silent"),
    ],
    { default: "info" },
  ),
  /** Hard limit for graceful shutdown; keep it below the orchestrator's kill timeout (`docker stop`: 10 s by default). */
  SHUTDOWN_TIMEOUT_MS: Type.Integer({ minimum: 1, default: 8000 }),
});

export type Config = Static<typeof ConfigSchema>;

export class ConfigError extends Error {
  override name = "ConfigError";
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // Same steps as TypeBox's own corrective parse pipeline, spelled out:
  // fill defaults → coerce strings → drop unrelated env vars → validate.
  let value: unknown = { ...env };
  value = Value.Default(ConfigSchema, value);
  value = Value.Convert(ConfigSchema, value);
  value = Value.Clean(ConfigSchema, value);

  if (!Value.Check(ConfigSchema, value)) {
    const problems = Value.Errors(ConfigSchema, value).map(
      (error) =>
        `  ${error.instancePath.slice(1) || "(root)"}: ${error.message}`,
    );
    throw new ConfigError(`Invalid configuration:\n${problems.join("\n")}`);
  }
  return value;
}
