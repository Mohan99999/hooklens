import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState, type FormEvent } from "react"
import { FormError } from "@/components/form"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createOrganization, listOrganizations, logout, type User } from "@/lib/auth"

const STORAGE_KEY = "hooklens.organization" // an id only, never a token

const readStored = () => {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

export function AccountBar({ user }: { user: User }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState(readStored)
  const [newName, setNewName] = useState<string | null>(null)
  const organizations = useQuery({ queryKey: ["organizations"], queryFn: listOrganizations })

  const list = organizations.data?.organizations ?? []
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

  const create = useMutation({
    mutationFn: createOrganization,
    onSuccess: async ({ organization }) => {
      await queryClient.invalidateQueries({ queryKey: ["organizations"] })
      select(organization.id)
      setNewName(null)
    },
  })
  const signOut = useMutation({
    mutationFn: logout,
    // Only after the server confirms: otherwise the user would believe they are logged out when they are not.
    onSuccess: async () => {
      queryClient.clear()
      await navigate({ to: "/login" })
    },
  })

  const submitNew = (event: FormEvent) => {
    event.preventDefault()
    if (newName?.trim()) create.mutate(newName.trim())
  }

  return (
    <header className="border-b px-6 py-3 md:px-10">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="organization" className="text-sm text-muted-foreground">
          Organization
        </label>
        <select
          id="organization"
          className="h-8 rounded-md border border-input bg-card px-2 text-sm"
          value={current?.id ?? ""}
          disabled={!current}
          onChange={(e) => select(e.target.value)}
        >
          {list.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name} ({o.role})
            </option>
          ))}
        </select>
        {newName === null ? (
          <Button variant="ghost" size="sm" onClick={() => setNewName("")}>
            New organization
          </Button>
        ) : (
          <form onSubmit={submitNew} className="flex items-center gap-2">
            <Input aria-label="New organization name" className="h-8 w-48" maxLength={100} autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} />
            <Button type="submit" size="sm" disabled={create.isPending || !newName.trim()}>
              Create
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setNewName(null)}>
              Cancel
            </Button>
          </form>
        )}
        <span className="ml-auto text-sm text-muted-foreground">{user.email}</span>
        <Button variant="outline" size="sm" onClick={() => signOut.mutate()} disabled={signOut.isPending}>
          Log out
        </Button>
      </div>
      <div className="mt-2 empty:hidden">
        <FormError message={(organizations.error ?? create.error ?? signOut.error)?.message} />
      </div>
    </header>
  )
}
