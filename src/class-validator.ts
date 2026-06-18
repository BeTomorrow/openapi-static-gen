import type { AstNode } from './ast.js'
import { getConstLiteralValue, getDecoratorName, getIdentifierName } from './ast.js'
import { resolveConstValues } from './const-enums.js'
import { collectImports } from './resolve-imports.js'
import type { JsonSchema } from './types.js'

export type ClassValidatorContext = {
  filePath: string
  projectRoot: string
  resolveEnumSchema: (enumName: string) => JsonSchema | undefined
}

export type ClassValidatorResult = {
  schema: JsonSchema
  optional?: boolean
  excluded?: boolean
}

function getDecoratorCall(decorator: AstNode): AstNode | undefined {
  const expression = decorator.expression
  return expression?.type === 'CallExpression' ? expression : undefined
}

function readObjectExpression(node: AstNode | null | undefined): Record<string, unknown> {
  if (!node || node.type !== 'ObjectExpression') {
    return {}
  }

  const options: Record<string, unknown> = {}

  for (const property of node.properties ?? []) {
    if (property.type !== 'Property') {
      continue
    }

    const key = getIdentifierName(property.key) ?? getConstLiteralValue(property.key)
    if (typeof key !== 'string') {
      continue
    }

    const literal = getConstLiteralValue(property.value)
    if (literal !== undefined) {
      options[key] = literal
    }
  }

  return options
}

function getDecoratorNumericArg(decorator: AstNode, index = 0): number | undefined {
  const call = getDecoratorCall(decorator)
  const arg = call?.arguments?.[index]
  const value = getConstLiteralValue(arg)

  return typeof value === 'number' ? value : undefined
}

function getDecoratorIdentifierArg(decorator: AstNode, index = 0): string | undefined {
  const call = getDecoratorCall(decorator)
  const arg = call?.arguments?.[index]
  return getIdentifierName(arg)
}

function getDecoratorOptions(decorator: AstNode, index = 0): Record<string, unknown> {
  const call = getDecoratorCall(decorator)
  return readObjectExpression(call?.arguments?.[index])
}

function resolveImportedConstValues(
  constName: string,
  fromFile: string,
  projectRoot: string,
): unknown[] | undefined {
  const localValues = resolveConstValues(constName, fromFile)
  if (localValues) {
    return localValues
  }

  const binding = collectImports(fromFile, projectRoot).find((item) => item.localName === constName)
  if (!binding) {
    return undefined
  }

  return resolveConstValues(binding.importedName, binding.sourcePath)
}

function resolveTypeDecoratorClassName(decorator: AstNode): string | undefined {
  const call = getDecoratorCall(decorator)
  const arg = call?.arguments?.[0]

  if (arg?.type === 'ArrowFunctionExpression') {
    return getIdentifierName(arg.body)
  }

  return getIdentifierName(arg)
}

function mergeSchemaConstraints(base: JsonSchema, constraints: JsonSchema): JsonSchema {
  if (base.$ref) {
    if (constraints.enum) {
      return {
        type: constraints.type ?? 'string',
        enum: constraints.enum,
      }
    }

    if (base.type === 'array' && constraints.items) {
      return { ...base, items: constraints.items }
    }

    if (!constraints.$ref) {
      const { type: _type, properties: _properties, ...refFriendly } = constraints
      if (Object.keys(refFriendly).length > 0) {
        return { allOf: [base, refFriendly] }
      }
    }

    return constraints.$ref ? constraints : base
  }

  const merged: JsonSchema = { ...base, ...constraints }

  if (constraints.items && merged.type === 'array') {
    merged.items = mergeSchemaConstraints(merged.items ?? { type: 'object' }, constraints.items)
  }

  return merged
}

export function hasExcludeDecorator(decorators: AstNode[] | undefined): boolean {
  return (decorators ?? []).some((decorator) => getDecoratorName(decorator) === 'Exclude')
}

export function applyClassValidatorDecorators(
  baseSchema: JsonSchema,
  decorators: AstNode[] | undefined,
  context: ClassValidatorContext,
): ClassValidatorResult {
  if (hasExcludeDecorator(decorators)) {
    return { schema: baseSchema, excluded: true }
  }

  let schema: JsonSchema = { ...baseSchema }
  let optional: boolean | undefined
  let isArray = schema.type === 'array'
  let nestedClassName: string | undefined
  let validateNestedEach = false

  for (const decorator of decorators ?? []) {
    const name = getDecoratorName(decorator)
    if (!name) {
      continue
    }

    switch (name) {
      case 'IsOptional':
        optional = true
        break
      case 'IsNotEmpty':
      case 'IsDefined':
        optional = false
        break
      case 'IsString': {
        const options = getDecoratorOptions(decorator)
        if (options.each === true || isArray) {
          schema = mergeSchemaConstraints(schema, { type: 'array', items: { type: 'string' } })
          isArray = true
        } else {
          schema = mergeSchemaConstraints(schema, { type: 'string' })
        }
        break
      }
      case 'IsNumber':
      case 'IsPositive':
      case 'IsNegative': {
        const options = getDecoratorOptions(decorator)
        const numberSchema: JsonSchema = { type: 'number' }
        if (options.each === true || isArray) {
          schema = mergeSchemaConstraints(schema, { type: 'array', items: numberSchema })
          isArray = true
        } else {
          schema = mergeSchemaConstraints(schema, numberSchema)
        }
        break
      }
      case 'IsInt': {
        const options = getDecoratorOptions(decorator)
        const integerSchema: JsonSchema = { type: 'integer' }
        if (options.each === true || isArray) {
          schema = mergeSchemaConstraints(schema, { type: 'array', items: integerSchema })
          isArray = true
        } else {
          schema = mergeSchemaConstraints(schema, integerSchema)
        }
        break
      }
      case 'IsBoolean':
        schema = mergeSchemaConstraints(schema, { type: 'boolean' })
        break
      case 'IsEmail':
        schema = mergeSchemaConstraints(schema, { type: 'string', format: 'email' })
        break
      case 'IsDateString':
        schema = mergeSchemaConstraints(schema, { type: 'string', format: 'date' })
        break
      case 'IsUUID':
        schema = mergeSchemaConstraints(schema, { type: 'string', format: 'uuid' })
        break
      case 'IsUrl':
        schema = mergeSchemaConstraints(schema, { type: 'string', format: 'uri' })
        break
      case 'IsArray':
        schema = mergeSchemaConstraints(schema, {
          type: 'array',
          items: schema.items ?? { type: 'object', additionalProperties: true },
        })
        isArray = true
        break
      case 'IsObject':
        schema = mergeSchemaConstraints(schema, { type: 'object', additionalProperties: true })
        break
      case 'IsEnum': {
        const enumName = getDecoratorIdentifierArg(decorator, 0)
        if (!enumName) {
          break
        }

        const refName = schema.$ref?.replace('#/components/schemas/', '')
        if (refName === enumName) {
          break
        }

        const enumSchema = context.resolveEnumSchema(enumName)
        const options = getDecoratorOptions(decorator)
        const enumConstraint: JsonSchema = enumSchema?.enum
          ? { type: enumSchema.type ?? 'string', enum: enumSchema.enum }
          : { $ref: `#/components/schemas/${enumName}` }

        if (options.each === true || isArray) {
          schema = mergeSchemaConstraints(schema, { type: 'array', items: enumConstraint })
          isArray = true
        } else if (schema.$ref) {
          schema = enumConstraint
        } else {
          schema = mergeSchemaConstraints(schema, enumConstraint)
        }
        break
      }
      case 'IsIn': {
        if (schema.$ref) {
          break
        }

        const constName = getDecoratorIdentifierArg(decorator, 0)
        const values = constName
          ? resolveImportedConstValues(constName, context.filePath, context.projectRoot)
          : undefined
        const options = getDecoratorOptions(decorator)

        if (!values || values.length === 0) {
          break
        }

        const enumConstraint: JsonSchema = {
          type: values.every((value) => typeof value === 'number') ? 'number' : 'string',
          enum: values,
        }

        if (options.each === true || isArray) {
          schema = mergeSchemaConstraints(schema, { type: 'array', items: enumConstraint })
          isArray = true
        } else {
          schema = mergeSchemaConstraints(schema, enumConstraint)
        }
        break
      }
      case 'Min':
        schema = mergeSchemaConstraints(schema, { minimum: getDecoratorNumericArg(decorator, 0) })
        break
      case 'Max':
        schema = mergeSchemaConstraints(schema, { maximum: getDecoratorNumericArg(decorator, 0) })
        break
      case 'MinLength':
        schema = mergeSchemaConstraints(schema, { minLength: getDecoratorNumericArg(decorator, 0) })
        break
      case 'MaxLength':
        schema = mergeSchemaConstraints(schema, { maxLength: getDecoratorNumericArg(decorator, 0) })
        break
      case 'Length': {
        const min = getDecoratorNumericArg(decorator, 0)
        const max = getDecoratorNumericArg(decorator, 1)
        schema = mergeSchemaConstraints(schema, {
          ...(min !== undefined ? { minLength: min } : {}),
          ...(max !== undefined ? { maxLength: max } : {}),
        })
        break
      }
      case 'ArrayMinSize':
        schema = mergeSchemaConstraints(schema, { minItems: getDecoratorNumericArg(decorator, 0) })
        break
      case 'ArrayMaxSize':
        schema = mergeSchemaConstraints(schema, { maxItems: getDecoratorNumericArg(decorator, 0) })
        break
      case 'Matches': {
        const pattern = getConstLiteralValue(getDecoratorCall(decorator)?.arguments?.[0])
        if (typeof pattern === 'string') {
          schema = mergeSchemaConstraints(schema, { type: 'string', pattern })
        }
        break
      }
      case 'Type':
        nestedClassName = resolveTypeDecoratorClassName(decorator) ?? nestedClassName
        break
      case 'ValidateNested': {
        const options = getDecoratorOptions(decorator)
        validateNestedEach = options.each === true || validateNestedEach
        break
      }
      default:
        break
    }
  }

  if (nestedClassName) {
    const nestedRef: JsonSchema = { $ref: `#/components/schemas/${nestedClassName}` }
    if (validateNestedEach || isArray || schema.type === 'array') {
      schema = mergeSchemaConstraints(schema, { type: 'array', items: nestedRef })
    } else {
      schema = mergeSchemaConstraints(schema, nestedRef)
    }
  }

  return { schema, optional }
}
