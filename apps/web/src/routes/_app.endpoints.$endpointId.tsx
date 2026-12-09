import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import { ConfirmButton, SecretReveal, StatusPill } from "@/components/controls"
import { EndpointForm } from "@/components/endpoint-form"
import { FormError } from "@/components/form"
import { PageHeader, Panel } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useOrganization } from "@/lib/organization"
import { deleteEndpoint, getEndpoint, rotateSecret, updateEndpoint } from "@/lib/resources"

export const Route = createFileRoute("/_app/endpoints/$endpointId")({ component: EndpointDetail })

function EndpointDetail() {
  const { endpointId } = Route.useParams()
  const org = useOrganization()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const queryKey = ["org", org.id, "endpoints", endpointId]
  const query = useQuery({ queryKey, queryFn: () => getEndpoint(org.id, endpointId), retry: false })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["org", org.id, "endpoints"] })

  const update = useMutation({
    mutationFn: (input: Parameters<typeof updateEndpoint>[2]) => updateEndpoint(org.id, endpointId, input),
    onSuccess: refresh,
  })
  const rotate = useMutation({ mutationFn: () => rotateSecret(org.id, endpointId), gcTime: 0 })
  const remove = useMutation({
    mutationFn: () => deleteEndpoint(org.id, endpointId),
    onSuccess: async () => {
      queryClient.removeQueries({ queryKey })
      await refresh()
      await navigate({ to: "/endpoints" })
    },
  })

  const back = <Link to="/endpoints" className="text-sm text-primary underline">All endpoints</Link>
  if (query.isPending) return <Skeleton className="h-64 w-full" />
  if (query.error) {
    return (
      <div className="space-y-4">
        <FormError message={query.error.message} />
        {back}
      </div>
    )
  }
  const endpoint = query.data.endpoint

  return (
    <>
      <PageHeader title={endpoint.name} description={endpoint.url} actions={back} />
      <div className="space-y-6">
        <Panel className="flex flex-wrap items-center gap-3">
          <StatusPill on={endpoint.enabled} onLabel="Enabled" offLabel="Disabled" />
          <Button variant="outline" size="sm" disabled={update.isPending} onClick={() => update.mutate({ enabled: !endpoint.enabled })}>
            {endpoint.enabled ? "Disable" : "Enable"}
          </Button>
          <ConfirmButton label="Rotate secret" question="The old secret stops being valid." onConfirm={() => rotate.mutate()} disabled={rotate.isPending} />
          <ConfirmButton label="Delete" question="Delete this endpoint?" onConfirm={() => remove.mutate()} disabled={remove.isPending} />
        </Panel>
        <FormError message={(rotate.error ?? remove.error)?.message} />
        {rotate.data && (
          <SecretReveal title="New signing secret" secret={rotate.data.signingSecret} onDone={() => rotate.reset()} />
        )}
        <Panel>
          <h2 className="mb-4 font-medium">Configuration</h2>
          <EndpointForm
            key={endpoint.updatedAt}
            initial={endpoint}
            submitLabel="Save changes"
            pending={update.isPending}
            error={update.error?.message}
            onSubmit={(values) => update.mutate(values)}
          />
        </Panel>
      </div>
    </>
  )
}
