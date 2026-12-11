const help = `Usage: spinningcogs <command>

  serve [--check]         Run the receiver or check its setup
  runs [limit]            List recent runs as JSON (default: 25, max: 100)
  cleanup-preview [ID]    Show which runs are ready for cleanup`

async function main([command, ...args]: string[]) {
  if (!command || command === '--help' || command === '-h') {
    console.log(help)
    return
  }
  if (command === 'serve' && (args.length === 0 || (args.length === 1 && args[0] === '--check'))) {
    const { runServer } = await import('./engine/server.ts')
    await runServer({ check: args[0] === '--check' })
    return
  }
  if (command === 'runs' && args.length <= 1) {
    const { queuePath } = await import('./config.ts')
    const { parseRunLimit, readRuns } = await import('./runs.ts')
    console.log(JSON.stringify({ runs: readRuns(queuePath(), parseRunLimit(args[0])) }))
    return
  }
  if (command === 'cleanup-preview') {
    const { runCleanupPreview } = await import('./engine/cleanup-preview.ts')
    await runCleanupPreview(args)
    return
  }
  throw new Error(help)
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error('SpinningCogs:', error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
