import { createEndpointSchema } from "@hooklens/shared"
import { z } from "zod"

const { name, url, description, eventTypes } = createEndpointSchema.shape

export const splitEventTypes = (text: string) => text.split(/[\s,]+/).filter(Boolean)

/** The form has one text box for event types; the API rules are applied to the list it contains. */
export const endpointFormSchema = z.object({
  name,
  url,
  description,
  eventTypes: z.string().transform((text, ctx) => {
    const result = eventTypes.safeParse(splitEventTypes(text))
    if (result.success) return result.data
    ctx.addIssue({ code: "custom", message: result.error.issues[0]!.message })
    return z.NEVER
  }),
})
