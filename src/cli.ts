#!/usr/bin/env node
import path from 'node:path'
import {
  loadConfigFromPath,
  resolveConfigFilePath,
  resolveProjectRoot,
} from './config.js'
import {
  formatLintResults,
  SPECTRAL_SEVERITY_WARNING,
  type SpectralLintSummary,
} from './spectral-lint.js'
import { generateOpenApiFile } from './generate.js'

function parseArgs(argv: string[]): {
  projectRoot?: string
  controllerFile?: string
  outputFile?: string
  title?: string
  configPath?: string
  lint: boolean
  spectralRulesetPath?: string
} {
  let projectRoot: string | undefined
  let controllerFile: string | undefined
  let allControllers = false
  let outputFile: string | undefined
  let title: string | undefined
  let configPath: string | undefined
  let lint = false
  let spectralRulesetPath: string | undefined

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    const next = argv[index + 1]

    switch (arg) {
      case '--root':
        projectRoot = next ?? ''
        index += 1
        break
      case '--controller':
        controllerFile = next ?? ''
        index += 1
        break
      case '--all-controllers':
        allControllers = true
        break
      case '--out':
        outputFile = next ?? ''
        index += 1
        break
      case '--title':
        title = next
        index += 1
        break
      case '--config':
        configPath = next
        index += 1
        break
      case '--lint':
        lint = true
        break
      case '--lint-ruleset':
        spectralRulesetPath = next
        index += 1
        break
      default:
        break
    }
  }

  if (controllerFile && allControllers) {
    throw new Error('Cannot use both --controller and --all-controllers')
  }

  return {
    projectRoot,
    controllerFile,
    outputFile,
    title,
    configPath,
    lint,
    spectralRulesetPath,
  }
}

function resolveCliOptions(argv: string[]) {
  const cwd = process.cwd()
  const cli = parseArgs(argv)
  const configFilePath = resolveConfigFilePath({
    cwd,
    projectRoot: cli.projectRoot,
    configPath: cli.configPath,
  })
  const fileConfig = configFilePath ? loadConfigFromPath(configFilePath) : {}

  const projectRoot = resolveProjectRoot(cwd, cli.projectRoot ?? fileConfig.root)
  const outputFile = cli.outputFile ?? fileConfig.out

  if (!projectRoot || !outputFile) {
    throw new Error(
      'Usage: openapi-gen [--root <projectRoot>] [--out <outputPath>] [--controller <controllerPath>] [--all-controllers] [--config <configPath>] [--title <title>] [--lint] [--lint-ruleset <path>]\n' +
        'Provide --root and --out, or set "root" and "out" in openapi-gen.config.json (in the current directory).',
    )
  }

  return {
    projectRoot,
    controllerFile: cli.controllerFile,
    outputFile,
    title: cli.title,
    configPath: configFilePath ?? undefined,
    lint: cli.lint,
    spectralRulesetPath: cli.spectralRulesetPath,
  }
}

function reportLintSummary(summary: SpectralLintSummary): void {
  console.error(
    `Spectral: ${summary.errorCount} error(s), ${summary.warningCount} warning(s)`,
  )

  const formatted = formatLintResults(summary.results, {
    minSeverity: SPECTRAL_SEVERITY_WARNING,
  })

  if (formatted) {
    console.error(formatted)
  }

  if (summary.errorCount > 0) {
    process.exitCode = 1
  }
}

async function main(): Promise<void> {
  const args = resolveCliOptions(process.argv.slice(2))

  const lintSummary = await generateOpenApiFile({
    projectRoot: args.projectRoot,
    controllerFile: args.controllerFile,
    outputFile: args.outputFile,
    title: args.title,
    configPath: args.configPath,
    lint: args.lint,
    spectralRulesetPath: args.spectralRulesetPath,
  })

  const output = path.isAbsolute(args.outputFile)
    ? args.outputFile
    : path.join(args.projectRoot, args.outputFile)

  console.log(`Generated OpenAPI spec: ${output}`)

  if (lintSummary) {
    reportLintSummary(lintSummary)
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
