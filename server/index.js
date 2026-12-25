import 'dotenv/config'
import { app } from './app.js'
import { seedAdmin } from './services/users.service.js'

const port = Number(process.env.PORT) || 3002

if (!process.env.JWT_SECRET) console.warn('JWT_SECRET is not set')

seedAdmin()

app.listen(port, '127.0.0.1', error => {
  // Express 5 passes listen errors (port in use) to this callback.
  if (error) throw error
  console.log(`Talents server running on port ${port}`)
})
