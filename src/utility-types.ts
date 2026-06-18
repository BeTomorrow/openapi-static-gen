import type { AstNode } from './ast.js'
import { getConstLiteralValue, getIdentifierName } from './ast.js'
import type { JsonSchema } from './types.js'

export const UTILITY_TYPE_NAMES = new Set([
  'Partial',
  'Required',
  'Readonly',
  'Pick',
  'Omit',
  'Record',
  'ReadonlyArray',
  'Array',
])

export function extractUnionLiteralKeys(node: AstNode | null | undefined): string[] {
  if (!node) {
    return []
  }

  if (node.type === 'TSUnionType') {
    return node.types.flatMap((member: AstNode) => extractUnionLiteralKeys(member))
  }

  if (node.type === 'TSLiteralType') {
    const value = getConstLiteralValue(node.literal)
    return value !== undefined ? [String(value)] : []
  }

  const identifier = getIdentifierName(node)
  return identifier ? [identifier] : []
}

export function mergeObjectSchemas(schemas: JsonSchema[]): JsonSchema {
  const properties: Record<string, JsonSchema> = {}
  const required: string[] = []

  for (const schema of schemas) {
    if (!schema.properties) {
      continue
    }

    Object.assign(properties, schema.properties)
    if (schema.required) {
      required.push(...schema.required)
    }
  }

  if (Object.keys(properties).length === 0) {
    return { type: 'object', properties: {} }
  }

  return {
    type: 'object',
    properties,
    ...(required.length > 0 ? { required: [...new Set(required)] } : {}),
  }
}

export function materializeObjectSchema(schema: JsonSchema, resolveRef: (typeName: string) => JsonSchema | undefined): JsonSchema {
  if (schema.$ref) {
    const typeName = schema.$ref.replace('#/components/schemas/', '')
    const resolved = resolveRef(typeName)
    if (!resolved) {
      return schema
    }

    return materializeObjectSchema(resolved, resolveRef)
  }

  if (schema.allOf) {
    return mergeObjectSchemas(schema.allOf.map((part) => materializeObjectSchema(part, resolveRef)))
  }

  return schema
}

export function applyPartial(schema: JsonSchema): JsonSchema {
  if (schema.allOf) {
    return {
      allOf: schema.allOf.map((part) => applyPartial(part)),
    }
  }

  if (!schema.properties) {
    return schema
  }

  const { required: _required, ...rest } = schema
  return rest
}

export function applyRequired(schema: JsonSchema): JsonSchema {
  if (!schema.properties) {
    return schema
  }

  return {
    ...schema,
    required: Object.keys(schema.properties),
  }
}

export function applyPick(schema: JsonSchema, keys: string[]): JsonSchema {
  if (!schema.properties || keys.length === 0) {
    return { type: 'object', properties: {} }
  }

  const properties: Record<string, JsonSchema> = {}
  for (const key of keys) {
    const propertySchema = schema.properties[key]
    if (propertySchema) {
      properties[key] = propertySchema
    }
  }

  const required = (schema.required ?? []).filter((key) => keys.includes(key))

  return {
    type: 'object',
    properties,
    ...(required.length > 0 ? { required } : {}),
  }
}

export function applyOmit(schema: JsonSchema, keys: string[]): JsonSchema {
  if (!schema.properties) {
    return { type: 'object', properties: {} }
  }

  const omitKeys = new Set(keys)
  const properties = Object.fromEntries(
    Object.entries(schema.properties).filter(([key]) => !omitKeys.has(key)),
  )
  const required = (schema.required ?? []).filter((key) => !omitKeys.has(key))

  return {
    type: 'object',
    properties,
    ...(required.length > 0 ? { required } : {}),
  }
}

export type UtilityTypeResolver = {
  resolveType: (node: AstNode) => JsonSchema | undefined
  resolveRawType: (node: AstNode) => JsonSchema | undefined
}

export function resolveUtilityTypeSchema(
  utilityName: string,
  params: AstNode[],
  resolver: UtilityTypeResolver,
): JsonSchema | undefined {
  switch (utilityName) {
    case 'Array':
    case 'ReadonlyArray': {
      const element = params[0] ? resolver.resolveRawType(params[0]) : undefined
      return {
        type: 'array',
        items: element ?? { type: 'object', additionalProperties: true },
      }
    }

    case 'Record': {
      if (params.length < 2) {
        return { type: 'object', additionalProperties: true }
      }

      const valueSchema = resolver.resolveRawType(params[1])
      if (
        !valueSchema ||
        (valueSchema.type === 'object' &&
          valueSchema.additionalProperties === true &&
          !valueSchema.properties)
      ) {
        return { type: 'object', additionalProperties: true }
      }

      return { type: 'object', additionalProperties: valueSchema }
    }

    case 'Partial': {
      const base = params[0] ? resolver.resolveType(params[0]) : undefined
      return base ? applyPartial(base) : undefined
    }

    case 'Required': {
      const base = params[0] ? resolver.resolveType(params[0]) : undefined
      return base ? applyRequired(base) : undefined
    }

    case 'Readonly': {
      return params[0] ? resolver.resolveType(params[0]) : undefined
    }

    case 'Pick': {
      const base = params[0] ? resolver.resolveType(params[0]) : undefined
      const keys = extractUnionLiteralKeys(params[1])
      return base ? applyPick(base, keys) : undefined
    }

    case 'Omit': {
      const base = params[0] ? resolver.resolveType(params[0]) : undefined
      const keys = extractUnionLiteralKeys(params[1])
      return base ? applyOmit(base, keys) : undefined
    }

    default:
      return undefined
  }
}
