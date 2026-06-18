import type { OpenApiGenConfig } from './config.js'
import type { JsonSchema, OpenApiDocument, OpenApiOperation } from './types.js'

export type OpenApiSpecVersion = '3.0' | '3.1'

const JSON_SCHEMA_DIALECT = 'https://spec.openapis.org/oas/3.1/dialect'

export function resolveOpenApiSpecVersion(config: OpenApiGenConfig): '3.0.0' | '3.1.0' {
  const version = config.openApiVersion ?? '3.0'

  if (version === '3.1' || version === '3.1.0') {
    return '3.1.0'
  }

  return '3.0.0'
}

export function isOpenApi31(specVersion: string): boolean {
  return specVersion.startsWith('3.1')
}

function applyNullableOpenApi31(schema: JsonSchema): JsonSchema {
  if (schema.allOf?.length === 1 && schema.allOf[0]?.$ref) {
    const refOnly = schema.allOf.every((part, index) => {
      if (index === 0) {
        return Boolean(part.$ref)
      }

      return Object.keys(part).length === 0
    })

    if (refOnly) {
      return { anyOf: [schema.allOf[0], { type: 'null' }] }
    }
  }

  if (schema.type !== undefined) {
    const baseTypes = Array.isArray(schema.type)
      ? schema.type.filter((value) => value !== 'null')
      : [schema.type]

    return {
      ...schema,
      type: [...baseTypes, 'null'],
    }
  }

  if (schema.$ref && Object.keys(schema).length === 1) {
    return { anyOf: [{ $ref: schema.$ref }, { type: 'null' }] }
  }

  const { nullable: _nullable, ...rest } = schema
  if (Object.keys(rest).length === 0) {
    return { type: 'null' }
  }

  return { anyOf: [rest, { type: 'null' }] }
}

export function serializeSchemaForOpenApiVersion(schema: JsonSchema, specVersion: string): JsonSchema {
  if (!isOpenApi31(specVersion)) {
    return schema
  }

  const { nullable, ...rest } = schema
  let result: JsonSchema = { ...rest }

  if (result.properties) {
    result.properties = Object.fromEntries(
      Object.entries(result.properties).map(([key, value]) => [
        key,
        serializeSchemaForOpenApiVersion(value, specVersion),
      ]),
    )
  }

  if (result.items) {
    result.items = serializeSchemaForOpenApiVersion(result.items, specVersion)
  }

  if (result.allOf) {
    result.allOf = result.allOf.map((part) => serializeSchemaForOpenApiVersion(part, specVersion))
  }

  if (result.oneOf) {
    result.oneOf = result.oneOf.map((part) => serializeSchemaForOpenApiVersion(part, specVersion))
  }

  if (result.anyOf) {
    result.anyOf = result.anyOf.map((part) => serializeSchemaForOpenApiVersion(part, specVersion))
  }

  if (result.additionalProperties && typeof result.additionalProperties === 'object') {
    result.additionalProperties = serializeSchemaForOpenApiVersion(result.additionalProperties, specVersion)
  }

  if (nullable) {
    result = applyNullableOpenApi31(result)
  }

  return result
}

function serializeOperationResponses(
  responses: OpenApiOperation['responses'],
  specVersion: string,
): OpenApiOperation['responses'] {
  if (!responses) {
    return responses
  }

  return Object.fromEntries(
    Object.entries(responses).map(([statusCode, response]) => [
      statusCode,
      {
        ...response,
        content: response.content
          ? Object.fromEntries(
              Object.entries(response.content).map(([mediaType, media]) => [
                mediaType,
                {
                  ...media,
                  schema: serializeSchemaForOpenApiVersion(media.schema, specVersion),
                },
              ]),
            )
          : undefined,
      },
    ]),
  )
}

export function serializeOpenApiDocument(document: OpenApiDocument, specVersion: string): OpenApiDocument {
  if (!isOpenApi31(specVersion)) {
    return { ...document, openapi: specVersion }
  }

  const schemas = Object.fromEntries(
    Object.entries(document.components.schemas).map(([name, schema]) => [
      name,
      serializeSchemaForOpenApiVersion(schema, specVersion),
    ]),
  )

  const paths = Object.fromEntries(
    Object.entries(document.paths).map(([path, methods]) => [
      path,
      Object.fromEntries(
        Object.entries(methods).map(([method, operation]) => [
          method,
          {
            ...operation,
            parameters: operation?.parameters?.map((parameter) => ({
              ...parameter,
              schema: serializeSchemaForOpenApiVersion(parameter.schema, specVersion),
            })),
            requestBody: operation?.requestBody
              ? {
                  ...operation.requestBody,
                  content: Object.fromEntries(
                    Object.entries(operation.requestBody.content).map(([mediaType, media]) => [
                      mediaType,
                      {
                        ...media,
                        schema: serializeSchemaForOpenApiVersion(media.schema, specVersion),
                      },
                    ]),
                  ),
                }
              : undefined,
            responses: operation?.responses
              ? serializeOperationResponses(operation.responses, specVersion)
              : undefined,
          },
        ]),
      ),
    ]),
  )

  return {
    ...document,
    openapi: specVersion,
    jsonSchemaDialect: JSON_SCHEMA_DIALECT,
    paths,
    components: {
      ...document.components,
      schemas,
    },
  }
}
