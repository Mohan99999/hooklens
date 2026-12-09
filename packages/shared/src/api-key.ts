import { z } from "zod";

export const createApiKeySchema = z.object({
  name: z.string().trim().min(1, "This field is required").max(100),
});
