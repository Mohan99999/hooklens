import { describe, expect, it } from "vitest"
import { DELIVERY_STATUSES } from "./status-badge"

describe("DELIVERY_STATUSES", () => {
  it("matches the lifecycle in the spec", () => {
    expect([...DELIVERY_STATUSES]).toEqual([
      "pending",
      "queued",
      "processing",
      "succeeded",
      "retrying",
      "failed",
      "cancelled",
    ])
  })
})
