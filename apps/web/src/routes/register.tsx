import { zodResolver } from "@hookform/resolvers/zod"
import { registerSchema } from "@hooklens/shared"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import { useForm } from "react-hook-form"
import { AuthCard, Field, FormError } from "@/components/form"
import { Button } from "@/components/ui/button"
import { register as createAccount } from "@/lib/auth"

export const Route = createFileRoute("/register")({ component: Register })

function Register() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(registerSchema) })
  const submit = useMutation({
    mutationFn: createAccount,
    onSuccess: async () => {
      queryClient.clear()
      await navigate({ to: "/" })
    },
  })
  const errors = formState.errors

  return (
    <AuthCard
      title="Create your account"
      footer={<>Already registered? <Link to="/login" className="text-primary underline">Log in</Link></>}
    >
      <form method="post" noValidate className="space-y-4" onSubmit={handleSubmit((values) => submit.mutate(values))}>
        <FormError message={submit.error?.message} />
        <Field label="Your name" autoComplete="name" error={errors.name?.message} {...register("name")} />
        <Field label="Organization name" autoComplete="organization" error={errors.organizationName?.message} {...register("organizationName")} />
        <Field label="Email" type="email" autoComplete="email" error={errors.email?.message} {...register("email")} />
        <Field label="Password" type="password" autoComplete="new-password" error={errors.password?.message} {...register("password")} />
        <Button type="submit" className="w-full" disabled={submit.isPending}>
          {submit.isPending ? "Creating account…" : "Create account"}
        </Button>
      </form>
    </AuthCard>
  )
}
