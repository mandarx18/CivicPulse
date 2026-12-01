import { spawn } from 'node:child_process'

const isWindows = process.platform === 'win32'
const npmCommand = 'npm'
const commands = [
  ['backend', ['run', 'dev:server']],
  ['frontend', ['run', 'dev:frontend']],
]

const children = commands.map(([name, args]) => {
  const child = spawn(npmCommand, args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
    // Node 22+ can reject spawning .cmd shims directly on Windows with EINVAL.
    // These commands and arguments are fixed by this file, so using cmd.exe is safe here.
    shell: isWindows,
  })

  child.on('error', (error) => {
    console.error(`${name} failed to start:`, error.message)
    shutdown(1)
  })

  child.on('exit', (code, signal) => {
    if (!stopping && code !== 0) {
      console.error(`${name} exited unexpectedly (${signal || code})`)
      shutdown(code || 1)
    }
  })

  return child
})

let stopping = false

function shutdown(exitCode = 0) {
  if (stopping) return
  stopping = true
  for (const child of children) {
    if (!child.killed) child.kill('SIGTERM')
  }
  setTimeout(() => process.exit(exitCode), 100).unref()
}

process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))
