import { createContext, useContext } from "react"
import type { Organization } from "./auth"

export const OrganizationContext = createContext<Organization | null>(null)

/** The organization chosen in the header. Only used inside the signed-in layout, which provides it. */
export function useOrganization() {
  const organization = useContext(OrganizationContext)
  if (!organization) throw new Error("No organization selected")
  return organization
}
