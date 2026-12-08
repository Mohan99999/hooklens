import { cn } from "@/lib/utils"

/** Delivery lifecycle states from the spec (section 15). */
export const DELIVERY_STATUSES = [
  "pending",
  "queued",
  "processing",
  "succeeded",
  "retrying",
  "failed",
  "cancelled",
] as const
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number]

const STYLES: Record<DeliveryStatus, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-status-pending/15 text-status-pending" },
  queued: { label: "Queued", cls: "bg-status-neutral/15 text-status-neutral" },
  processing: { label: "Processing", cls: "bg-status-processing/15 text-status-processing" },
  succeeded: { label: "Delivered", cls: "bg-status-success/15 text-status-success" },
  retrying: { label: "Retrying", cls: "bg-status-retry/15 text-status-retry" },
  failed: { label: "Failed", cls: "bg-status-failed/15 text-status-failed" },
  cancelled: { label: "Cancelled", cls: "bg-status-neutral/15 text-status-neutral" },
}

export function StatusBadge({ status, className }: { status: DeliveryStatus; className?: string }) {
  const s = STYLES[status]
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        s.cls,
        className,
      )}
    >
      {s.label}
    </span>
  )
}
