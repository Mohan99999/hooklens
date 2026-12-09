import { z } from "zod";

export const baseEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
  WEB_ORIGIN: z.string().url().default("http://localhost:5173"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
});

export type BaseEnv = z.infer<typeof baseEnvSchema>;

/** Parses env and throws one readable error listing every problem. Never prints values. */
export function parseEnv(source: Record<string, string | undefined>): BaseEnv {
  return parseWith(baseEnvSchema, source);
}

export function parseApiEnv(source: Record<string, string | undefined>) {
  return parseWith(apiEnvSchema, source);
}

function parseWith<T extends z.ZodType>(schema: T, source: Record<string, string | undefined>): z.infer<T> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n - ${problems.join("\n - ")}`);
  }
  return result.data;
}

/** Settings only the API needs; the worker must not require the signing secret. */
export const apiEnvSchema = baseEnvSchema
  .extend({
    JWT_ACCESS_SECRET: z.string().min(32),
    // Encrypts endpoint signing secrets. Changing it makes stored secrets unreadable.
    SECRET_ENCRYPTION_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, "must be 64 hex characters"),
    ALLOW_PRIVATE_DESTINATIONS: z
      .enum(["true", "false"])
      .default("false")
      .transform((v) => v === "true"),
  })
  .refine((env) => !(env.NODE_ENV === "production" && env.ALLOW_PRIVATE_DESTINATIONS), {
    path: ["ALLOW_PRIVATE_DESTINATIONS"],
    message: "must not be enabled in production",
  });
