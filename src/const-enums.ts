import type { AstNode } from './ast.js'
import { getConstLiteralValue, getIdentifierName } from './ast.js'
import { parseTypeScriptFile } from './parse-file.js'
import type { JsonSchema } from './types.js'

function constAssertionExpression(init: AstNode | null | undefined): AstNode | null | undefined {
  if (!init) {
    return undefined
  }

  if (init.type === 'TSAsExpression') {
    return init.expression
  }

  return init
}

export function extractConstAssertionValues(init: AstNode | null | undefined): unknown[] | undefined {
  const expression = constAssertionExpression(init)
  if (!expression) {
    return undefined
  }

  if (expression.type === 'ArrayExpression') {
    const values = expression.elements
      .map((element: AstNode) => getConstLiteralValue(element))
      .filter((value: unknown) => value !== undefined)

    return values.length > 0 ? values : undefined
  }

  if (expression.type === 'ObjectExpression') {
    const values = expression.properties
      .map((property: AstNode) => {
        if (property.type !== 'Property') {
          return undefined
        }

        return getConstLiteralValue(property.value)
      })
      .filter((value: unknown) => value !== undefined)

    return values.length > 0 ? values : undefined
  }

  return undefined
}

function enumMembers(node: AstNode): AstNode[] {
  if (Array.isArray(node.members)) {
    return node.members
  }

  if (Array.isArray(node.body?.members)) {
    return node.body.members
  }

  return []
}

export function enumDeclarationToSchema(node: AstNode): JsonSchema {
  const values: Array<string | number> = []
  let numericCounter = 0

  for (const member of enumMembers(node)) {
    const memberName = getIdentifierName(member.id)
    const literalValue = getConstLiteralValue(member.initializer)

    if (typeof literalValue === 'string' || typeof literalValue === 'number') {
      values.push(literalValue)
      if (typeof literalValue === 'number') {
        numericCounter = literalValue + 1
      }
      continue
    }

    if (member.initializer?.type === 'UnaryExpression' && member.initializer.operator === '-') {
      const operand = getConstLiteralValue(member.initializer.argument)
      if (typeof operand === 'number') {
        values.push(-operand)
        numericCounter = -operand + 1
        continue
      }
    }

    if (!member.initializer && memberName) {
      values.push(numericCounter)
      numericCounter += 1
    }
  }

  if (values.length === 0) {
    return { type: 'string' }
  }

  const type = values.every((value) => typeof value === 'number') ? 'number' : 'string'
  return { type, enum: values }
}

export function valuesToEnumSchema(values: unknown[]): JsonSchema {
  const type = values.every((value) => typeof value === 'number') ? 'number' : 'string'
  return { type, enum: values }
}

export function findConstInitializer(programBody: AstNode[], constName: string): AstNode | undefined {
  for (const node of programBody) {
    if (node.type === 'ExportNamedDeclaration' && node.declaration?.type === 'VariableDeclaration') {
      for (const declarator of node.declaration.declarations ?? []) {
        if (getIdentifierName(declarator.id) === constName) {
          return declarator.init
        }
      }
    }

    if (node.type === 'VariableDeclaration') {
      for (const declarator of node.declarations ?? []) {
        if (getIdentifierName(declarator.id) === constName) {
          return declarator.init
        }
      }
    }
  }

  return undefined
}

export function resolveConstValues(constName: string, filePath: string): unknown[] | undefined {
  const { program } = parseTypeScriptFile(filePath)
  const init = findConstInitializer(program.body as AstNode[], constName)
  return extractConstAssertionValues(init)
}

export function unwrapTypeAnnotation(node: AstNode | null | undefined): AstNode | null | undefined {
  if (!node) {
    return undefined
  }

  if (node.type === 'TSTypeAnnotation') {
    return node.typeAnnotation
  }

  if (node.type === 'TSParenthesizedType') {
    return node.typeAnnotation
  }

  return node
}

export function indexedConstAccessToSchema(node: AstNode, filePath: string): JsonSchema | undefined {
  if (node.type !== 'TSIndexedAccessType') {
    return undefined
  }

  if (node.indexType?.type !== 'TSNumberKeyword') {
    return undefined
  }

  const objectType = unwrapTypeAnnotation(node.objectType)
  if (objectType?.type !== 'TSTypeQuery') {
    return undefined
  }

  const constName = getIdentifierName(objectType.exprName)
  if (!constName) {
    return undefined
  }

  const values = resolveConstValues(constName, filePath)
  if (!values || values.length === 0) {
    return undefined
  }

  return valuesToEnumSchema(values)
}
