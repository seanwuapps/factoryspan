#!/usr/bin/env node

const help = `Usage: factoryspan <command>

  serve [--check]         Run the receiver or check its setup
  runs [limit]            List recent runs as JSON (default: 25, max: 100)
  cleanup-preview [ID]    Show which runs are ready for cleanup`

async function main([command, ...args]) {
  if (!command || command === '--help' || command === '-h') {
    console.log(help)
    return
  }
  if (command === 'serve' && (args.length === 0 || (args.length === 1 && args[0] === '--check'))) {
    const { runServer } = await import('../src/engine/server.mjs')
    await runServer({ check: args[0] === '--check' })
    return
  }
  if (command === 'runs' && args.length <= 1) {
    const { queuePath } = await import('../src/config.mjs')
    const { parseRunLimit, readRuns } = await import('../src/runs.mjs')
    console.log(JSON.stringify({ runs: readRuns(queuePath(), parseRunLimit(args[0])) }))
    return
  }
  if (command === 'cleanup-preview') {
    const { runCleanupPreview } = await import('../src/engine/cleanup-preview.mjs')
    await runCleanupPreview(args)
    return
  }
  throw new Error(help)
}

main(process.argv.slice(2)).catch((error) => {
  console.error('Factory Span:', error.message)
  process.exitCode = 1
})
