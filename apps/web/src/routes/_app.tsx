import { useQuery } from "@tanstack/react-query"
import { Navigate, Outlet, createFileRoute } from "@tanstack/react-router"
import { AccountBar } from "@/components/account-bar"
import { AppShell } from "@/components/app-shell"
import { FormError } from "@/components/form"
import { Button } from "@/components/ui/button"
import { ApiRequestError, getMe } from "@/lib/auth"

// Layout for every signed-in page. The redirect is a convenience: the API enforces access itself.
export const Route = createFileRoute("/_app")({ component: SignedIn })

function SignedIn() {
  const me = useQuery({ queryKey: ["me"], queryFn: getMe, retry: false })

  if (me.error instanceof ApiRequestError && me.error.status === 401) return <Navigate to="/login" />
  if (me.data) {
    return (
      <AppShell header={<AccountBar user={me.data.user} />}>
        <Outlet />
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
