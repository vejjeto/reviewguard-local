import { z } from "zod";

const EnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: z.string().min(1).default("file:./data/reviewguard.db"),
  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3010"),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function loadEnv(
  raw: Record<string, string | undefined> = process.env,
): AppEnv {
  if (raw.SKIP_ENV_VALIDATION === "true") {
    return {
      NODE_ENV: "production",
      DATABASE_URL: raw.DATABASE_URL || "file:./data/reviewguard.db",
      NEXT_PUBLIC_APP_URL: raw.NEXT_PUBLIC_APP_URL || "http://localhost:3010",
      LOG_LEVEL: "info",
    };
  }
  return EnvSchema.parse(raw);
}
