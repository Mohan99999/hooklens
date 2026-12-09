import { zodResolver } from "@hookform/resolvers/zod"
import { loginSchema } from "@hooklens/shared"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router"
import { useForm } from "react-hook-form"
import { AuthCard, Field, FormError } from "@/components/form"
import { Button } from "@/components/ui/button"
import { login } from "@/lib/auth"

export const Route = createFileRoute("/login")({ component: Login })

function Login() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { register, handleSubmit, formState } = useForm({ resolver: zodResolver(loginSchema) })
  const submit = useMutation({
    mutationFn: login,
    onSuccess: async () => {
      queryClient.clear() // never show the previous account's cached data
      await navigate({ to: "/" })
    },
  })

  return (
    <AuthCard
      title="Log in"
      footer={<>No account? <Link to="/register" className="text-primary underline">Register</Link></>}
    >
      {/* method="post": if scripts have not loaded, the password must never end up in the URL. */}
      <form method="post" noValidate className="space-y-4" onSubmit={handleSubmit((values) => submit.mutate(values))}>
        <FormError message={submit.error?.message} />
        <Field label="Email" type="email" autoComplete="email" error={formState.errors.email?.message} {...register("email")} />
        <Field label="Password" type="password" autoComplete="current-password" error={formState.errors.password?.message} {...register("password")} />
        <Button type="submit" className="w-full" disabled={submit.isPending}>
          {submit.isPending ? "Logging in…" : "Log in"}
        </Button>
      </form>
    </AuthCard>
  )
}
