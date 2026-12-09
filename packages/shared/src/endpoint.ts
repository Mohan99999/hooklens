import { z } from "zod";

export const eventTypeSchema = z
  .string()
  .max(100)
  .regex(/^[a-z0-9_]+(\.[a-z0-9_]+)*$/, "Use lower-case words joined by dots, like order.created");

const fields = {
  name: z.string().trim().min(1, "This field is required").max(100),
  url: z.string().trim().min(1, "This field is required").max(2048),
  description: z.string().trim().max(500),
  enabled: z.boolean(),
  eventTypes: z
    .array(eventTypeSchema)
    .min(1, "Subscribe to at least one event type")
    .max(20, "At most 20 event types")
    .transform((types) => [...new Set(types)]),
};

export const createEndpointSchema = z.object({
  ...fields,
  description: fields.description.default(""),
  enabled: fields.enabled.default(true),
});

// No defaults here: a field left out of an update must stay as it is.
export const updateEndpointSchema = z
  .object(fields)
  .partial()
  .refine((value) => Object.keys(value).length > 0, "Nothing to update");

export type CreateEndpointInput = z.infer<typeof createEndpointSchema>;
export type UpdateEndpointInput = z.infer<typeof updateEndpointSchema>;
