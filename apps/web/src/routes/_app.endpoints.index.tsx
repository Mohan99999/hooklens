import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, createFileRoute } from "@tanstack/react-router"
import { useState } from "react"
import { SecretReveal, StatusPill } from "@/components/controls"
import { EndpointForm } from "@/components/endpoint-form"
import { FormError } from "@/components/form"
import { PageHeader, Panel } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useOrganization } from "@/lib/organization"
import { createEndpoint, listEndpoints } from "@/lib/resources"

export const Route = createFileRoute("/_app/endpoints/")({ component: Endpoints })

function Endpoints() {
  const org = useOrganization()
  const queryClient = useQueryClient()
  const [adding, setAdding] = useState(false)
  const queryKey = ["org", org.id, "endpoints"]
  const list = useQuery({ queryKey, queryFn: () => listEndpoints(org.id) })
  const create = useMutation({
    mutationFn: (input: Parameters<typeof createEndpoint>[1]) => createEndpoint(org.id, input),
    gcTime: 0, // the response holds a secret; do not keep it cached
    onSuccess: async () => {
      setAdding(false)
      await queryClient.invalidateQueries({ queryKey })
    },
  })

  return (
    <>
      <PageHeader
        title="Endpoints"
        description="Where HookLens will send this organization's events."
        actions={
          !adding && (
            <Button size="sm" onClick={() => { create.reset(); setAdding(true) }}>
              New endpoint
            </Button>
          )
        }
      />
      <div className="space-y-6">
        {create.data && (
          <SecretReveal
            title={`Signing secret for ${create.data.endpoint.name}`}
            secret={create.data.signingSecret}
            onDone={() => create.reset()}
          />
        )}
        {adding && (
          <Panel className="space-y-4">
            <EndpointForm
              submitLabel="Create endpoint"
              pending={create.isPending}
              error={create.error?.message}
              onSubmit={(values) => create.mutate({ ...values, enabled: true })}
            />
            <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>Cancel</Button>
          </Panel>
        )}
        {list.isPending && <Skeleton className="h-32 w-full" />}
        <FormError message={list.error?.message} />
        {list.data?.endpoints.length === 0 && (
          <Panel>
            <p className="text-sm text-muted-foreground">No endpoints yet. Create one to say where events should go.</p>
          </Panel>
        )}
        {!!list.data?.endpoints.length && (
          <Panel className="p-0">
            <ul className="divide-y">
              {list.data.endpoints.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm">
                  <div className="min-w-0">
                    <Link to="/endpoints/$endpointId" params={{ endpointId: e.id }} className="font-medium text-primary underline-offset-4 hover:underline">
                      {e.name}
                    </Link>
                    <p className="truncate font-mono text-muted-foreground">{e.url}</p>
                    <p className="text-muted-foreground">{e.eventTypes.join(", ")}</p>
                  </div>
                  <StatusPill on={e.enabled} onLabel="Enabled" offLabel="Disabled" />
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  )
}
