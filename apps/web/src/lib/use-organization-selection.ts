import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { listOrganizations } from "./auth"

const STORAGE_KEY = "hooklens.organization" // an id only, never a token

const readStored = () => {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

export function useOrganizationSelection(enabled: boolean) {
  const [selected, setSelected] = useState<string | null>(readStored)
  const query = useQuery({ queryKey: ["organizations"], queryFn: listOrganizations, enabled })
  const list = query.data?.organizations ?? []
  // A stored id that is not in this user's list (another account, old data) is ignored.
  const current = list.find((o) => o.id === selected) ?? list[0]
  const select = (id: string) => {
    setSelected(id)
    try {
      localStorage.setItem(STORAGE_KEY, id)
    } catch {
      // The choice just will not be remembered.
    }
  }
  return { list, current, select, error: query.error?.message }
}
