import { useQuery } from "@tanstack/react-query"
import { Navigate, Outlet, createFileRoute } from "@tanstack/react-router"
import { AccountBar } from "@/components/account-bar"
import { AppShell } from "@/components/app-shell"
import { FormError } from "@/components/form"
import { Button } from "@/components/ui/button"
import { ApiRequestError, getMe } from "@/lib/auth"
import { OrganizationContext } from "@/lib/organization"
import { useOrganizationSelection } from "@/lib/use-organization-selection"

// Layout for every signed-in page. The redirect is a convenience: the API enforces access itself.
export const Route = createFileRoute("/_app")({ component: SignedIn })

function SignedIn() {
  const me = useQuery({ queryKey: ["me"], queryFn: getMe, retry: false })
  const organizations = useOrganizationSelection(!!me.data)

  if (me.error instanceof ApiRequestError && me.error.status === 401) return <Navigate to="/login" />
  if (me.data) {
    return (
      <AppShell
        header={
          <AccountBar
            user={me.data.user}
            list={organizations.list}
            current={organizations.current}
            select={organizations.select}
            loadError={organizations.error}
          />
        }
      >
        {organizations.current && (
          <OrganizationContext.Provider value={organizations.current}>
            {/* The key remounts the page on switching, so nothing from the previous organization stays. */}
            <div key={organizations.current.id}>
              <Outlet />
            </div>
          </OrganizationContext.Provider>
        )}
      </AppShell>
    )
  }
  if (me.error) {
    // The API being down is not a reason to send the user to the login page.
    return (
      <main className="mx-auto max-w-sm space-y-4 px-4 py-20">
        <FormError message={me.error.message} />
        <Button onClick={() => me.refetch()}>Try again</Button>
      </main>
    )
  }
  return <p className="px-6 py-20 text-center text-sm text-muted-foreground">Loading…</p>
}
