import { useState } from "react"
import { Button } from "@/components/ui/button"

/** Two clicks for anything destructive. */
export function ConfirmButton({ label, question, onConfirm, disabled }: {
  label: string
  question: string
  onConfirm: () => void
  disabled?: boolean
}) {
  const [asking, setAsking] = useState(false)
  if (!asking) {
    return (
      <Button variant="outline" size="sm" disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </Button>
    )
  }
  return (
    <span className="flex flex-wrap items-center gap-2 text-sm">
      <span>{question}</span>
      <Button variant="destructive" size="sm" onClick={() => { setAsking(false); onConfirm() }}>
        Yes, {label.toLowerCase()}
      </Button>
      <Button variant="ghost" size="sm" onClick={() => setAsking(false)}>
        Cancel
      </Button>
    </span>
  )
}

/** A secret the server will never send again. Held in memory only; gone once dismissed. */
export function SecretReveal({ title, secret, onDone }: { title: string; secret: string; onDone: () => void }) {
  const [status, setStatus] = useState("")
  const copy = () =>
    navigator.clipboard.writeText(secret).then(
      () => setStatus("Copied"),
      () => setStatus("Copy failed: select the text and copy it"),
    )
  return (
    <div role="status" className="space-y-3 rounded-xl border border-primary/40 bg-accent p-5">
      <p className="font-medium">{title}</p>
      <p className="text-sm text-muted-foreground">Copy it now. It will not be shown again.</p>
      <code data-testid="secret" className="block overflow-x-auto rounded-md border bg-card px-3 py-2 text-sm">
        {secret}
      </code>
      <div className="flex items-center gap-3">
        <Button size="sm" onClick={copy}>Copy</Button>
        <Button size="sm" variant="outline" onClick={onDone}>Done</Button>
        <span className="text-sm text-muted-foreground">{status}</span>
      </div>
    </div>
  )
}

export function StatusPill({ on, onLabel, offLabel }: { on: boolean; onLabel: string; offLabel: string }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
        on ? "bg-status-success/15 text-status-success" : "bg-muted text-muted-foreground"
      }`}
    >
      {on ? onLabel : offLabel}
    </span>
  )
}
