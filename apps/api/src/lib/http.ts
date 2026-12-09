import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { z } from "zod";
import { HttpError } from "./errors.js";

export const smallBody = bodyLimit({
  maxSize: 10 * 1024,
  onError: () => {
    throw new HttpError(413, "PAYLOAD_TOO_LARGE", "Request body is too large");
  },
});

export async function readBody<T extends z.ZodType>(c: Context, schema: T): Promise<z.infer<T>> {
  // Requiring JSON means another site's plain HTML form cannot submit here.
  if (!c.req.header("content-type")?.startsWith("application/json")) {
    throw new HttpError(400, "INVALID_CONTENT_TYPE", "Send application/json");
  }
  const body: unknown = await c.req.json().catch(() => {
    throw new HttpError(400, "INVALID_JSON", "Body is not valid JSON");
  });
  const result = schema.safeParse(body);
  if (!result.success) {
    // Field names and rules only; never echo the submitted values.
    const message = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new HttpError(422, "VALIDATION_FAILED", message);
  }
  return result.data;
}
