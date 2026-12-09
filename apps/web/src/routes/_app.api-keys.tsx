import { zodResolver } from "@hookform/resolvers/zod"
import { createApiKeySchema } from "@hooklens/shared"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { useForm } from "react-hook-form"
import { ConfirmButton, SecretReveal, StatusPill } from "@/components/controls"
import { Field, FormError } from "@/components/form"
import { PageHeader, Panel } from "@/components/page"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useOrganization } from "@/lib/organization"
import { createApiKey, listApiKeys, revokeApiKey } from "@/lib/resources"

export const Route = createFileRoute("/_app/api-keys")({ component: ApiKeys })

const date = (value: string | null) => (value ? new Date(value).toLocaleString() : "Never")

function ApiKeys() {
  const org = useOrganization()
  const queryClient = useQueryClient()
  const queryKey = ["org", org.id, "api-keys"]
  const list = useQuery({ queryKey, queryFn: () => listApiKeys(org.id) })
  const refresh = () => queryClient.invalidateQueries({ queryKey })
  const form = useForm({ resolver: zodResolver(createApiKeySchema), defaultValues: { name: "" } })
  const create = useMutation({
    mutationFn: (name: string) => createApiKey(org.id, name),
    gcTime: 0,
    onSuccess: async () => {
      form.reset()
      await refresh()
    },
  })
  const revoke = useMutation({ mutationFn: (id: string) => revokeApiKey(org.id, id), onSuccess: refresh })

  return (
    <>
      <PageHeader title="API keys" description="Your applications will use these to send events to HookLens." />
      <div className="space-y-6">
        <Panel>
          <form method="post" noValidate className="flex flex-wrap items-end gap-3" onSubmit={form.handleSubmit((v) => create.mutate(v.name))}>
            <div className="min-w-60 flex-1">
              <Field label="New key name" placeholder="Production server" error={form.formState.errors.name?.message} {...form.register("name")} />
            </div>
            <Button type="submit" disabled={create.isPending}>Create key</Button>
          </form>
        </Panel>
        <FormError message={(create.error ?? revoke.error ?? list.error)?.message} />
        {create.data && (
          <SecretReveal title={`API key: ${create.data.apiKey.name}`} secret={create.data.key} onDone={() => create.reset()} />
        )}
        {list.isPending && <Skeleton className="h-32 w-full" />}
        {list.data?.apiKeys.length === 0 && (
          <Panel>
            <p className="text-sm text-muted-foreground">No API keys yet.</p>
          </Panel>
        )}
        {!!list.data?.apiKeys.length && (
          <Panel className="p-0">
            <ul className="divide-y">
              {list.data.apiKeys.map((k) => (
                <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm">
                  <div>
                    <p className="font-medium">{k.name}</p>
                    <p className="font-mono text-muted-foreground">{k.prefix}…</p>
                    <p className="text-muted-foreground">
                      Created {date(k.createdAt)} · Last used: {date(k.lastUsedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <StatusPill on={!k.revokedAt} onLabel="Active" offLabel="Revoked" />
                    {!k.revokedAt && (
                      <ConfirmButton label="Revoke" question="Apps using this key will stop working." onConfirm={() => revoke.mutate(k.id)} />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>
    </>
  )
}
