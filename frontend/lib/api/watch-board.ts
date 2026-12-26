import { getFastApiBaseUrl, request } from './fastapi'

// Keep the periodic board refresh as a fallback across workers and outages.
export function watchBoard(refresh: () => void) {
  let stopped = false
  let socket: WebSocket | undefined
  let timer: ReturnType<typeof setTimeout>
  const retry = () => {
    if (!stopped) timer = setTimeout(connect, 10000)
  }
  async function connect() {
    try {
      const { ticket } = await request<{ticket:string}>('/live', { method:'POST' })
      if (stopped) return
      const ws = new WebSocket(getFastApiBaseUrl().replace(/^http/, 'ws') + '/api/v1/live')
      socket = ws
      ws.onopen = () => ws.send(ticket)
      ws.onmessage = event => {
        if (event.data === 'refresh') refresh()
      }
      ws.onclose = retry
    } catch { retry() }
  }
  void connect()
  return () => {
    stopped = true
    clearTimeout(timer)
    socket?.close()
  }
}
