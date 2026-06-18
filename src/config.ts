import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { GuardSecurityRule, OpenApiSecurityScheme } from './types.js'

export type OpenApiGenConfig = {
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

export function loadConfig(projectRoot: string, configPath?: string): OpenApiGenConfig {
  const resolvedPath = configPath
    ? path.isAbsolute(configPath)
      ? configPath
      : path.join(path.resolve(projectRoot), configPath)
    : path.join(path.resolve(projectRoot), 'openapi-gen.config.json')

  if (!existsSync(resolvedPath)) {
    return DEFAULT_CONFIG
  }

  const raw = JSON.parse(readFileSync(resolvedPath, 'utf8')) as OpenApiGenConfig
  return { ...DEFAULT_CONFIG, ...raw }
}

export function resolveTitle(config: OpenApiGenConfig, cliTitle?: string): string {
  return cliTitle ?? config.title ?? 'Generated API'
}
