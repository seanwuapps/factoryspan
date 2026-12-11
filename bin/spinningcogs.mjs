#!/usr/bin/env node

import { existsSync } from 'node:fs'

const source = new URL('../src/cli.ts', import.meta.url)
await import(existsSync(source) ? source.href : '../dist/cli.js')
