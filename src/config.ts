import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { GuardSecurityRule, OpenApiSecurityScheme } from './types.js'

export const DEFAULT_CONFIG_FILE = 'openapi-gen.config.json'

export type OpenApiGenConfig = {
  /** Project root (NestJS app). Used by the CLI when `--root` is omitted. */
  root?: string
  /** Output OpenAPI JSON path. Used by the CLI when `--out` is omitted. */
  out?: string
  title?: string
  parameterDescriptions?: Record<string, string>
  tagsBySourceFolder?: Record<string, string>
  /** Nest route version preference when duplicate path/method exist. */
  preferredApiVersion?: string
  /** OpenAPI specification version to emit (`3.0` or `3.1`). */
  openApiVersion?: '3.0' | '3.1' | '3.0.0' | '3.1.0'
  versionHeader?: string
  guardStatusCodes?: Record<string, string>
  exceptionDescriptions?: Record<string, string>
  securitySchemes?: Record<string, OpenApiSecurityScheme>
  guardSecuritySchemes?: Record<string, GuardSecurityRule>
  skipSecurityDecorators?: string[]
  /** Run Spectral after writing the spec (overridable via CLI `--lint`). */
  lintOnGenerate?: boolean
  /** Custom Spectral ruleset path (default: built-in openapi-gen ruleset). */
  spectralRulesetPath?: string
}

export const DEFAULT_CONFIG: OpenApiGenConfig = {}

export function resolveConfigFilePath(options: {
  cwd?: string
  projectRoot?: string
  configPath?: string
}): string | null {
  const cwd = path.resolve(options.cwd ?? process.cwd())

  if (options.configPath) {
    return path.isAbsolute(options.configPath)
      ? options.configPath
      : path.join(cwd, options.configPath)
  }

  if (options.projectRoot) {
    const projectConfig = path.join(path.resolve(options.projectRoot), DEFAULT_CONFIG_FILE)
    return existsSync(projectConfig) ? projectConfig : null
  }

  const cwdConfig = path.join(cwd, DEFAULT_CONFIG_FILE)
  return existsSync(cwdConfig) ? cwdConfig : null
}

export function loadConfigFromPath(configPath: string): OpenApiGenConfig {
  if (!existsSync(configPath)) {
    return DEFAULT_CONFIG
  }

  const raw = JSON.parse(readFileSync(configPath, 'utf8')) as OpenApiGenConfig
  return { ...DEFAULT_CONFIG, ...raw }
}

export function loadConfig(projectRoot: string, configPath?: string): OpenApiGenConfig {
  const resolvedPath = configPath
    ? path.isAbsolute(configPath)
      ? configPath
      : path.join(path.resolve(projectRoot), configPath)
    : path.join(path.resolve(projectRoot), DEFAULT_CONFIG_FILE)

  return loadConfigFromPath(resolvedPath)
}

export function resolveProjectRoot(cwd: string, root?: string): string | undefined {
  if (!root) {
    return undefined
  }

  return path.isAbsolute(root) ? path.resolve(root) : path.resolve(cwd, root)
}

export function resolveTitle(config: OpenApiGenConfig, cliTitle?: string): string {
  return cliTitle ?? config.title ?? 'Generated API'
}
