import type { OpenApiGenConfig } from './config.js'
import { exceptionToStatusCode, resolveParamDescription, summarizeDescription } from './jsdoc.js'
import { defaultStatusDescription } from './infer-errors.js'
import { buildDocumentSecuritySchemes } from './infer-security.js'
import { resolveOpenApiSpecVersion, serializeOpenApiDocument } from './openapi-version.js'
import {
  formatSkippedDuplicateRoute,
  shouldPreferRoute,
} from './duplicate-routes.js'
import type { ControllerRoute, JsonSchema, OpenApiDocument, TypeRef } from './types.js'
import type { SchemaRegistry } from './schema-registry.js'

function operationSummary(route: ControllerRoute): string {
  if (route.description) {
    return summarizeDescription(route.description)
  }

  const methodName = route.operationId.split('_').slice(1).join('_') || route.operationId
  return methodName
}

function requestBodyDescription(route: ControllerRoute): string | undefined {
  if (!route.jsdoc || !route.requestBodyVariableName) {
    return undefined
  }

  return (
    route.jsdoc.params[route.requestBodyVariableName] ??
    route.jsdoc.params.body ??
    route.jsdoc.params.payload
  )
}

function buildRequestBody(route: ControllerRoute, registry: SchemaRegistry) {
  if (!route.requestBodyType) {
    return undefined
  }

  const schema = registry.typeRefToSchema(route.requestBodyType, route.controllerFile)
  if (!schema) {
    return undefined
  }

  const description = requestBodyDescription(route)

  return {
    ...(description ? { description } : {}),
    required: route.requestBodyRequired ?? true,
    content: {
      'application/json': {
        schema,
      },
    },
  }
}

function errorDescriptionForException(
  exception: string,
  message: string | undefined,
  config: OpenApiGenConfig,
): string {
  if (message) {
    return message
  }

  const statusCode = exceptionToStatusCode(exception)
  if (config.exceptionDescriptions?.[exception]) {
    return config.exceptionDescriptions[exception]
  }

  return statusCode ? defaultStatusDescription(statusCode) : exception
}

function collectErrorResponses(
  route: ControllerRoute,
  config: OpenApiGenConfig,
): Record<string, { description: string }> {
  const responses: Record<string, { description: string }> = {}

  const addError = (statusCode: string | undefined, description: string) => {
    if (!statusCode || responses[statusCode]) {
      return
    }

    responses[statusCode] = { description }
  }

  for (const guardError of route.guardErrors ?? []) {
    addError(guardError.statusCode, guardError.description)
  }

  for (const thrown of route.inferredThrows ?? []) {
    addError(
      exceptionToStatusCode(thrown.exception),
      errorDescriptionForException(thrown.exception, thrown.message, config),
    )
  }

  for (const thrown of route.jsdoc?.throws ?? []) {
    const statusCode = exceptionToStatusCode(thrown.exception)
    if (!statusCode) {
      continue
    }

    responses[statusCode] = { description: thrown.description }
  }

  return responses
}

function buildResponse(route: ControllerRoute, registry: SchemaRegistry, config: OpenApiGenConfig) {
  const successStatusCode = route.successStatusCode ?? '200'
  const successDescription = route.jsdoc?.returns ?? 'Success'
  const schema = registry.typeRefToSchema(route.responseType, route.controllerFile)
  const responses: Record<string, { description: string; content?: { 'application/json': { schema: JsonSchema } } }> =
    collectErrorResponses(route, config)

  if (schema === undefined) {
    responses[successStatusCode] = { description: successDescription }
  } else {
    responses[successStatusCode] = {
      description: successDescription,
      content: {
        'application/json': {
          schema,
        },
      },
    }
  }

  return responses
}

export function buildOpenApiDocument(
  routes: ControllerRoute[],
  registry: SchemaRegistry,
  title: string,
  config: OpenApiGenConfig = {},
): OpenApiDocument {
  const paths: OpenApiDocument['paths'] = {}
  const routeByKey = new Map<string, ControllerRoute>()
  const skippedDuplicates: string[] = []
  const parameterDescriptions = config.parameterDescriptions ?? {}

  for (const route of routes) {
    const routeKey = `${route.method}:${route.path}`
    const incumbent = routeByKey.get(routeKey)
    paths[route.path] ??= {}

    if (incumbent && paths[route.path]![route.method]) {
      const preferCandidate = shouldPreferRoute(route, incumbent, config.preferredApiVersion)

      if (!preferCandidate) {
        skippedDuplicates.push(
          formatSkippedDuplicateRoute(route, incumbent, config.preferredApiVersion),
        )
        continue
      }

      skippedDuplicates.push(
        formatSkippedDuplicateRoute(incumbent, route, config.preferredApiVersion),
      )
    }

    routeByKey.set(routeKey, route)

    const requestBody = buildRequestBody(route, registry)

    const summary = route.version ? `${operationSummary(route)} (v${route.version})` : operationSummary(route)

    paths[route.path]![route.method] = {
      summary,
      ...(route.description && route.description !== summary ? { description: route.description } : {}),
      operationId: route.version
        ? `${route.operationId}_v${route.version.replace(/\./g, '_')}`
        : route.operationId,
      tags: route.tags,
      parameters: route.parameters.map(({ variableName, ...parameter }) => ({
        ...parameter,
        description:
          resolveParamDescription(route.jsdoc, { ...parameter, variableName }) ??
          parameterDescriptions[parameter.name],
      })),
      ...(requestBody ? { requestBody } : {}),
      ...(route.security ? { security: route.security } : {}),
      responses: buildResponse(route, registry, config),
    }
  }

  if (skippedDuplicates.length > 0) {
    console.warn(`Skipped ${skippedDuplicates.length} duplicate route(s):`)
    for (const duplicate of skippedDuplicates) {
      console.warn(`  - ${duplicate}`)
    }
  }

  const securitySchemes = buildDocumentSecuritySchemes(routes, config)
  const specVersion = resolveOpenApiSpecVersion(config)

  return serializeOpenApiDocument(
    {
      openapi: specVersion,
      info: {
        title,
        version: 'generated',
      },
      paths,
      components: {
        schemas: registry.getSchemas(),
        ...(securitySchemes ? { securitySchemes } : {}),
      },
    },
    specVersion,
  )
}

export function collectEntryTypes(routes: ControllerRoute[]): Array<{ name: string; fromFile: string }> {
  const entries: Array<{ name: string; fromFile: string }> = []
  const seen = new Set<string>()

  const visit = (typeRef: TypeRef, fromFile: string) => {
    if (typeRef.kind === 'reference') {
      const key = `${fromFile}::${typeRef.name}`
      if (!seen.has(key)) {
        seen.add(key)
        entries.push({ name: typeRef.name, fromFile })
      }
    }

    if (typeRef.kind === 'array') {
      visit(typeRef.element, fromFile)
    }

    if (typeRef.kind === 'union') {
      for (const member of typeRef.members) {
        visit(member, fromFile)
      }
    }
  }

  for (const route of routes) {
    if (route.requestBodyType) {
      visit(route.requestBodyType, route.controllerFile)
    }

    if (route.responseType.kind !== 'void' && route.responseType.kind !== 'null') {
      visit(route.responseType, route.controllerFile)
    }
  }

  return entries
}
