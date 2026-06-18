import { existsSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import spectralCore from '@stoplight/spectral-core'
import type { ISpectralDiagnostic } from '@stoplight/spectral-core'
import type { RulesetDefinition } from '@stoplight/spectral-core/ruleset'
import { oas } from '@stoplight/spectral-rulesets'

const { Spectral } = spectralCore

export const SPECTRAL_SEVERITY_ERROR = 0
export const SPECTRAL_SEVERITY_WARNING = 1
export const SPECTRAL_SEVERITY_INFO = 2
export const SPECTRAL_SEVERITY_HINT = 3

const SEVERITY_LABELS = ['error', 'warn', 'info', 'hint'] as const

/** Default ruleset tuned for openapi-gen output (duplicate operationIds, path params, etc.). */
export const DEFAULT_SPECTRAL_RULESET = {
  extends: [oas],
  rules: {
    'operation-operationId': 'off',
    'operation-description': 'off',
    'info-contact': 'off',
    'info-description': 'off',
    'info-license': 'off',
    'oas3-api-servers': 'off',
    'tag-description': 'off',
    'operation-tag-defined': 'off',
    'no-$ref-siblings': 'off',
    'operation-operationId-unique': 'error',
    'operation-tags': 'warn',
    'path-params': 'error',
  },
} as RulesetDefinition

export type SpectralLintSummary = {
  results: ISpectralDiagnostic[]
  errorCount: number
  warningCount: number
}

export type SpectralLintOptions = {
  projectRoot: string
  rulesetPath?: string
}

export async function resolveSpectralRuleset(
  options: SpectralLintOptions,
): Promise<RulesetDefinition> {
  if (options.rulesetPath) {
    return loadRulesetFile(options.rulesetPath, options.projectRoot)
  }

  return DEFAULT_SPECTRAL_RULESET
}

async function loadRulesetFile(
  rulesetPath: string,
  projectRoot: string,
): Promise<RulesetDefinition> {
  const resolvedPath = path.isAbsolute(rulesetPath)
    ? rulesetPath
    : path.join(path.resolve(projectRoot), rulesetPath)

  if (!existsSync(resolvedPath)) {
    throw new Error(`Spectral ruleset not found: ${resolvedPath}`)
  }

  const module = await import(pathToFileURL(resolvedPath).href)
  const ruleset = (module.default ?? module) as RulesetDefinition

  if (!ruleset || typeof ruleset !== 'object') {
    throw new Error(`Spectral ruleset must export a ruleset object: ${resolvedPath}`)
  }

  return ruleset
}

export function summarizeLintResults(results: ISpectralDiagnostic[]): SpectralLintSummary {
  const errorCount = results.filter((result) => result.severity === SPECTRAL_SEVERITY_ERROR).length
  const warningCount = results.filter(
    (result) => result.severity === SPECTRAL_SEVERITY_WARNING,
  ).length

  return { results, errorCount, warningCount }
}

export async function lintOpenApiDocument(
  document: Record<string, unknown>,
  options: SpectralLintOptions,
): Promise<SpectralLintSummary> {
  const ruleset = await resolveSpectralRuleset(options)
  const spectral = new Spectral()
  spectral.setRuleset(ruleset)
  const results = await spectral.run(document)
  return summarizeLintResults(results)
}

function formatLintDiagnostic(result: ISpectralDiagnostic): string {
  const severity = SEVERITY_LABELS[result.severity] ?? String(result.severity)
  const location = result.path.length > 0 ? result.path.join('.') : '(document)'

  return `  [${severity}] ${result.code} @ ${location}: ${result.message}`
}

export function formatLintResults(
  results: ISpectralDiagnostic[],
  options?: { minSeverity?: number },
): string {
  const minSeverity = options?.minSeverity ?? SPECTRAL_SEVERITY_HINT
  const filtered = results.filter((result) => result.severity <= minSeverity)

  if (filtered.length === 0) {
    return ''
  }

  return filtered.map(formatLintDiagnostic).join('\n')
}
