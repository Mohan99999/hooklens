import { zodResolver } from "@hookform/resolvers/zod"
import type { CreateEndpointInput } from "@hooklens/shared"
import { useForm } from "react-hook-form"
import { Field, FormError } from "@/components/form"
import { Button } from "@/components/ui/button"
import { endpointFormSchema } from "@/lib/endpoint-form"

type Values = Omit<CreateEndpointInput, "enabled">

export function EndpointForm({ initial, submitLabel, pending, error, onSubmit }: {
  initial?: Values
  submitLabel: string
  pending: boolean
  error?: string
  onSubmit: (values: Values) => void
}) {
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(endpointFormSchema),
    defaultValues: {
      name: initial?.name ?? "",
      url: initial?.url ?? "",
      description: initial?.description ?? "",
      eventTypes: initial?.eventTypes.join(", ") ?? "",
    },
  })
  const errors = formState.errors
  return (
    <form method="post" noValidate className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
      <FormError message={error} />
      <Field label="Name" error={errors.name?.message} {...register("name")} />
      <Field label="Destination URL" type="url" placeholder="https://example.com/webhooks" error={errors.url?.message} {...register("url")} />
      <Field label="Event types (separate with commas)" placeholder="order.created, order.updated" error={errors.eventTypes?.message} {...register("eventTypes")} />
      <Field label="Description (optional)" error={errors.description?.message} {...register("description")} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </Button>
    </form>
  )
}
