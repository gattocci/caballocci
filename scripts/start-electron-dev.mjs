import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const electronBinary = require('electron')

const env = { ...process.env, VITE_DEV_SERVER_URL: 'http://127.0.0.1:5173' }
delete env.ELECTRON_RUN_AS_NODE

const child = spawn(electronBinary, ['.'], { stdio: 'inherit', env })

child.on('error', error => {
  console.error(`No se pudo iniciar Electron: ${error.message}`)
  process.exit(1)
})

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  else process.exit(code ?? 0)
})
