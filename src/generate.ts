import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { loadConfig, resolveTitle, type OpenApiGenConfig } from './config.js'
import { clearParseCache } from './parse-file.js'
import { extractControllerRoutes } from './extract-controller.js'
import { discoverControllerFiles } from './discover-controllers.js'
import { SchemaRegistry } from './schema-registry.js'
import { buildOpenApiDocument, collectEntryTypes } from './build-document.js'
import type { ControllerRoute, OpenApiDocument } from './types.js'
import { lintOpenApiDocument, type SpectralLintSummary } from './spectral-lint.js'

export type GenerateOptions = {
  projectRoot: string
  controllerFile?: string
  controllerFiles?: string[]
  outputFile: string
  title?: string
  tags?: string[]
  config?: OpenApiGenConfig
  configPath?: string
  lint?: boolean
  spectralRulesetPath?: string
}

export type { SpectralLintSummary }

function resolveControllerPaths(options: GenerateOptions): string[] {
  const projectRoot = path.resolve(options.projectRoot)

  if (options.controllerFile) {
    return [
      path.isAbsolute(options.controllerFile)
        ? options.controllerFile
        : path.join(projectRoot, options.controllerFile),
    ]
  }

  if (options.controllerFiles && options.controllerFiles.length > 0) {
    return options.controllerFiles.map((controllerFile) =>
      path.isAbsolute(controllerFile) ? controllerFile : path.join(projectRoot, controllerFile),
    )
  }

  return discoverControllerFiles(path.join(projectRoot, 'src'))
}

export function generateOpenApiFromControllers(options: GenerateOptions): OpenApiDocument {
  clearParseCache()

  const projectRoot = path.resolve(options.projectRoot)
  const config = options.config ?? loadConfig(projectRoot, options.configPath)
  const title = resolveTitle(config, options.title)
  const controllerPaths = resolveControllerPaths(options)
  const routes: ControllerRoute[] = []
  const extractionErrors: string[] = []

  for (const controllerPath of controllerPaths) {
    try {
      const controllerRoutes = extractControllerRoutes(controllerPath, {
        projectRoot,
        tags: options.tags,
        config,
      })
      routes.push(...controllerRoutes)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      extractionErrors.push(`${path.relative(projectRoot, controllerPath)}: ${message}`)
    }
  }

  if (routes.length === 0) {
    throw new Error(
      `No routes extracted from ${controllerPaths.length} controller file(s).\n${extractionErrors.join('\n')}`,
    )
  }

  if (extractionErrors.length > 0) {
    console.warn(`Skipped ${extractionErrors.length} controller file(s) due to extraction errors:`)
    for (const extractionError of extractionErrors) {
      console.warn(`  - ${extractionError}`)
    }
  }

  const registry = new SchemaRegistry(projectRoot)
  registry.resolveEntryTypes(collectEntryTypes(routes))

  return buildOpenApiDocument(routes, registry, title, config)
}

export function generateOpenApiFromController(options: GenerateOptions): OpenApiDocument {
  if (!options.controllerFile) {
    throw new Error('controllerFile is required for single-controller generation')
  }

  return generateOpenApiFromControllers(options)
}

export async function generateOpenApiFile(
  options: GenerateOptions,
): Promise<SpectralLintSummary | undefined> {
  const projectRoot = path.resolve(options.projectRoot)
  const config = options.config ?? loadConfig(projectRoot, options.configPath)
  const document = generateOpenApiFromControllers({ ...options, config })
  const outputPath = path.isAbsolute(options.outputFile)
    ? options.outputFile
    : path.join(projectRoot, options.outputFile)

  mkdirSync(path.dirname(outputPath), { recursive: true })
  writeFileSync(outputPath, `${JSON.stringify(document, null, 2)}\n`, 'utf8')

  const shouldLint = options.lint ?? config.lintOnGenerate ?? false
  if (!shouldLint) {
    return undefined
  }

  return lintOpenApiDocument(document as Record<string, unknown>, {
    projectRoot,
    rulesetPath: options.spectralRulesetPath ?? config.spectralRulesetPath,
  })
}
