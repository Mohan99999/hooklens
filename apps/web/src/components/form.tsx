import type { ComponentProps, ReactNode } from "react"
import { Webhook } from "lucide-react"
import { Input } from "@/components/ui/input"

export function Field({ label, error, ...props }: ComponentProps<"input"> & { label: string; error?: string }) {
  const id = `field-${props.name}`
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <Input id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} {...props} />
      {error && (
        <p id={`${id}-error`} className="text-sm text-status-failed">
          {error}
        </p>
      )}
    </div>
  )
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-md border border-status-failed/40 bg-status-failed/10 px-3 py-2 text-sm text-status-failed">
      {message}
    </p>
  )
}

export function AuthCard({ title, children, footer }: { title: string; children: ReactNode; footer: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm space-y-5 rounded-xl border bg-card p-6">
        <div className="flex items-center gap-2 font-semibold">
          <Webhook className="size-5 text-primary" aria-hidden />
          HookLens
        </div>
        <h1 className="text-xl font-semibold">{title}</h1>
        {children}
        <p className="text-sm text-muted-foreground">{footer}</p>
      </div>
    </main>
  )
}
