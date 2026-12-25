import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'

const page = readFileSync(new URL('../dist/index.html', import.meta.url))
const port = Number(process.env.PORT) || 3002

createServer((req, res) => {
  if (req.url.startsWith('/api/')) {
    const ok = req.url === '/api/health'
    res.writeHead(ok ? 200 : 404, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify(ok ? { data: { ok: true }, error: null } : { data: null, error: 'Not found' }))
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  res.end(page)
}).listen(port, '127.0.0.1', () => console.log(`Talents server running on port ${port}`))
