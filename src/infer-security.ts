import type { AstNode } from './ast.js'
import { getDecoratorName } from './ast.js'
import type { OpenApiGenConfig } from './config.js'
import { collectGuardNames } from './infer-errors.js'
import type { GuardSecurityRule, OpenApiSecurityScheme, SecurityRequirement } from './types.js'

export type { GuardSecurityRule, OpenApiSecurityScheme, SecurityRequirement }

const DEFAULT_SECURITY_SCHEMES: Record<string, OpenApiSecurityScheme> = {
  bearerAuth: {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
    description: 'JWT access token obtained from the auth endpoints.',
  },
}

const DEFAULT_GUARD_SECURITY_RULES: Record<string, GuardSecurityRule> = {
  BearerGuard: 'bearerAuth',
  AnonymousOrBearerGuard: { scheme: 'bearerAuth', optional: true },
}

function normalizeRule(rule: GuardSecurityRule): { schemes: string[]; optional: boolean } {
  if (typeof rule === 'string') {
    return { schemes: [rule], optional: false }
  }

  if ('schemes' in rule) {
    return { schemes: rule.schemes, optional: rule.optional ?? false }
  }

  return { schemes: [rule.scheme], optional: rule.optional ?? false }
}

function hasSkipSecurityDecorator(
  decorators: AstNode[] | undefined,
  skipDecorators: string[] | undefined,
): boolean {
  if (!skipDecorators || skipDecorators.length === 0) {
    return false
  }

  const skip = new Set(skipDecorators)

  return (decorators ?? []).some((decorator) => {
    const name = getDecoratorName(decorator)
    return name !== undefined && skip.has(name)
  })
}

export function resolveSecuritySchemes(
  config: OpenApiGenConfig,
): Record<string, OpenApiSecurityScheme> {
  return {
    ...DEFAULT_SECURITY_SCHEMES,
    ...config.securitySchemes,
  }
}

export function resolveGuardSecurityRules(
  config: OpenApiGenConfig,
): Record<string, GuardSecurityRule> {
  return {
    ...DEFAULT_GUARD_SECURITY_RULES,
    ...config.guardSecuritySchemes,
  }
}

export function inferRouteSecurity(
  classDecorators: AstNode[] | undefined,
  methodDecorators: AstNode[] | undefined,
  config: OpenApiGenConfig = {},
): SecurityRequirement[] | undefined {
  if (
    hasSkipSecurityDecorator(methodDecorators, config.skipSecurityDecorators) ||
    hasSkipSecurityDecorator(classDecorators, config.skipSecurityDecorators)
  ) {
    return undefined
  }

  const rules = resolveGuardSecurityRules(config)
  const guardNames = [...collectGuardNames(classDecorators), ...collectGuardNames(methodDecorators)]
  const schemeRequired = new Map<string, boolean>()

  for (const guardName of guardNames) {
    const rule = rules[guardName]
    if (!rule) {
      continue
    }

    const { schemes, optional } = normalizeRule(rule)
    for (const scheme of schemes) {
      const previous = schemeRequired.get(scheme) ?? false
      schemeRequired.set(scheme, previous || !optional)
    }
  }

  if (schemeRequired.size === 0) {
    return undefined
  }

  const requirement: SecurityRequirement = {}
  let hasOptionalScheme = false

  for (const [scheme, required] of schemeRequired) {
    requirement[scheme] = []
    if (!required) {
      hasOptionalScheme = true
    }
  }

  return hasOptionalScheme ? [requirement, {}] : [requirement]
}

export function collectUsedSecuritySchemeNames(
  routes: Array<{ security?: SecurityRequirement[] }>,
): Set<string> {
  const used = new Set<string>()

  for (const route of routes) {
    for (const requirement of route.security ?? []) {
      for (const schemeName of Object.keys(requirement)) {
        if (schemeName) {
          used.add(schemeName)
        }
      }
    }
  }

  return used
}

export function buildDocumentSecuritySchemes(
  routes: Array<{ security?: SecurityRequirement[] }>,
  config: OpenApiGenConfig,
): Record<string, OpenApiSecurityScheme> | undefined {
  const allSchemes = resolveSecuritySchemes(config)
  const used = collectUsedSecuritySchemeNames(routes)
  const documentSchemes: Record<string, OpenApiSecurityScheme> = {}

  for (const schemeName of used) {
    const scheme = allSchemes[schemeName]
    if (scheme) {
      documentSchemes[schemeName] = scheme
    }
  }

  return Object.keys(documentSchemes).length > 0 ? documentSchemes : undefined
}
