import type { ReactNode } from "react"
import { Link } from "@tanstack/react-router"
import { KeyRound, LayoutDashboard, Link2, Webhook } from "lucide-react"
import type { LucideIcon } from "lucide-react"

type NavItem = { label: string; icon: LucideIcon; to: "/" | "/endpoints" | "/api-keys" }

// Add a link only when its page exists: no dead controls (spec section 20).
const NAV: { section: string; items: NavItem[] }[] = [
  { section: "Overview", items: [{ label: "System status", icon: LayoutDashboard, to: "/" }] },
  { section: "Webhooks", items: [{ label: "Endpoints", icon: Link2, to: "/endpoints" }] },
  { section: "Settings", items: [{ label: "API keys", icon: KeyRound, to: "/api-keys" }] },
]

export function AppShell({ header, children }: { header?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-background md:flex">
        <div className="flex h-14 items-center gap-2 border-b px-5">
          <Webhook className="size-5 text-primary" aria-hidden />
          <span className="font-semibold">HookLens</span>
        </div>
        <nav aria-label="Main" className="flex-1 space-y-5 overflow-y-auto p-3">
          {NAV.map((group) => (
            <div key={group.section}>
              <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                {group.section}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.label}>
                    <Link
                      to={item.to}
                      activeOptions={{ exact: item.to === "/" }}
                      activeProps={{ className: "bg-accent text-accent-foreground" }}
                      className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
                    >
                      <item.icon className="size-4" aria-hidden />
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">
        {header}
        {/* The sidebar is hidden on narrow screens, so they get the same links here. */}
        <nav aria-label="Main (small screens)" className="flex gap-4 border-b px-6 py-2 text-sm md:hidden">
          {NAV.flatMap((group) => group.items).map((item) => (
            <Link key={item.to} to={item.to} activeOptions={{ exact: item.to === "/" }} activeProps={{ className: "font-medium text-primary" }}>
              {item.label}
            </Link>
          ))}
        </nav>
        <main className="mx-auto max-w-6xl px-6 py-10 md:px-10">{children}</main>
      </div>
    </div>
  )
}
