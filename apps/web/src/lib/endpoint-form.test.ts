import { describe, expect, it } from "vitest"
import { endpointFormSchema } from "./endpoint-form"

const base = { name: "Orders", url: "https://example.com", description: "" }
const parse = (eventTypes: string) => endpointFormSchema.safeParse({ ...base, eventTypes })

describe("endpoint form", () => {
  it("splits on commas, spaces and new lines and removes duplicates", () => {
    expect(parse("order.created, order.updated\norder.created").data?.eventTypes).toEqual([
      "order.created",
      "order.updated",
    ])
  })
  it("reports one readable message on the event types field", () => {
    for (const [text, message] of [["", /at least one/i], ["Order Created", /lower-case/i]] as const) {
      const issue = parse(text).error!.issues[0]!
      expect(issue.path).toEqual(["eventTypes"])
      expect(issue.message).toMatch(message)
    }
  })
})
