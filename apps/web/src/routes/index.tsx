import { createFileRoute } from '@tanstack/react-router'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { API_URL, fetchReady } from '@/lib/api'
import { PageHeader, Panel, StatTile } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const [client] = useState(() => new QueryClient())
  return (
    <QueryClientProvider client={client}>
      <Status />
    </QueryClientProvider>
  )
}

function Status() {
  const { data, error, isPending, isFetching, refetch } = useQuery({
    queryKey: ['ready'],
    queryFn: ({ signal }) => fetchReady(signal),
    refetchInterval: 10_000,
    retry: false,
  })

  const refresh = (
    <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
      <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} aria-hidden />
      Refresh
    </Button>
  )

  return (
    <>
      <PageHeader
        title="System status"
        description={`Live dependency checks from ${API_URL}/health/ready`}
        actions={refresh}
      />

      {isPending && (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-status-failed/40 bg-status-failed/10 p-5 text-sm">
          <p className="font-medium text-status-failed">Cannot reach the API</p>
          <p className="mt-1 text-muted-foreground">
            Is it running? Start it with <code className="font-mono">pnpm dev:api</code>. ({error.message})
          </p>
        </div>
      )}

      {data && (
        <div aria-live="polite" className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatTile
              label="Overall"
              value={data.status === 'ready' ? 'Ready' : 'Degraded'}
              hint={data.status === 'ready' ? 'All dependencies are up' : 'A dependency is down'}
            />
            <StatTile label="Dependencies up" value={`${data.checks.filter((c) => c.status === 'up').length}/${data.checks.length}`} />
            <StatTile
              label="Slowest check"
              value={`${Math.max(0, ...data.checks.map((c) => c.ms))} ms`}
              hint="Time for the slowest dependency to answer"
            />
          </div>
          <Panel className="p-0">
            <ul className="divide-y">
              {data.checks.map((c) => (
                <li key={c.name} className="flex items-center justify-between px-5 py-4 text-sm">
                  <span className="font-medium capitalize">{c.name}</span>
                  <span className="flex items-center gap-3">
                    <span className="font-mono text-muted-foreground">{c.ms} ms</span>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-xs font-medium',
                        c.status === 'up'
                          ? 'bg-status-success/15 text-status-success'
                          : 'bg-status-failed/15 text-status-failed',
                      )}
                    >
                      {c.status === 'up' ? 'Up' : 'Down'}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </>
  )
}
