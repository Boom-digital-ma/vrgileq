import { createBrowserClient } from '@supabase/ssr'

let client: ReturnType<typeof createBrowserClient> | undefined

// Per-tab sequential lock avoiding browser-wide navigator.locks deadlocks
// and 10s AbortError timeouts during page refreshes / multi-tab sessions.
const lockQueues = new Map<string, Promise<unknown>>()

async function inProcessLock<R>(
  name: string,
  _acquireTimeout: number,
  fn: () => Promise<R>
): Promise<R> {
  const previous = lockQueues.get(name) ?? Promise.resolve()
  const next = previous.catch(() => undefined).then(() => fn())
  lockQueues.set(name, next)
  try {
    return await next
  } finally {
    if (lockQueues.get(name) === next) {
      lockQueues.delete(name)
    }
  }
}

export function createClient() {
  if (client) return client

  client = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        lock: inProcessLock,
      },
    }
  )

  return client
}
