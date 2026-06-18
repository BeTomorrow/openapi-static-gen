/* eslint-disable @typescript-eslint/no-explicit-any */

export type AstNode = Record<string, any>

export function walkAst(node: AstNode | null | undefined, visitor: (node: AstNode, parent: AstNode | null) => void): void {
  if (!node || typeof node !== 'object') {
    return
  }

  const stack: Array<{ node: AstNode; parent: AstNode | null }> = [{ node, parent: null }]

  while (stack.length > 0) {
    const current = stack.pop()
    if (!current) {
      continue
    }

    visitor(current.node, current.parent)

    for (const [key, value] of Object.entries(current.node)) {
      if (key === 'parent' || key === 'start' || key === 'end' || key === 'loc' || key === 'range') {
        continue
      }

      if (Array.isArray(value)) {
        for (const child of value) {
          if (child && typeof child === 'object' && child.type) {
            stack.push({ node: child, parent: current.node })
          }
        }
      } else if (value && typeof value === 'object' && value.type) {
        stack.push({ node: value, parent: current.node })
      }
    }
  }
}

export function getIdentifierName(node: AstNode | null | undefined): string | undefined {
  if (!node) {
    return undefined
  }

  if (node.type === 'Identifier') {
    return node.name
  }

  if (node.type === 'Literal' && typeof node.value === 'string') {
    return node.value
  }

  return undefined
}

export function getDecoratorName(decorator: AstNode): string | undefined {
  const expr = decorator.expression
  if (!expr) {
    return undefined
  }

  if (expr.type === 'CallExpression') {
    return getIdentifierName(expr.callee)
  }

  return getIdentifierName(expr)
}

export function getDecoratorArg(decorator: AstNode | undefined, index = 0): string | undefined {
  if (!decorator) {
    return undefined
  }

  const expr = decorator.expression
  if (expr?.type !== 'CallExpression') {
    return undefined
  }

  const arg = expr.arguments?.[index]
  if (!arg) {
    return undefined
  }

  if (arg.type === 'Literal') {
    return typeof arg.value === 'string' ? arg.value : String(arg.value)
  }

  return undefined
}

export function getConstLiteralValue(node: AstNode | null | undefined): string | number | boolean | undefined {
  if (!node) {
    return undefined
  }

  if (node.type === 'Literal') {
    return node.value
  }

  if (node.type === 'TSAsExpression') {
    return getConstLiteralValue(node.expression)
  }

  return undefined
}

export function unwrapPromiseType(typeNode: AstNode | null | undefined): AstNode | null | undefined {
  if (!typeNode) {
    return typeNode
  }

  const annotation = typeNode.type === 'TSTypeAnnotation' ? typeNode.typeAnnotation : typeNode

  if (annotation?.type === 'TSTypeReference' && getIdentifierName(annotation.typeName) === 'Promise') {
    return annotation.typeArguments?.params?.[0]
  }

  return annotation
}

export function typeNodeToRef(typeNode: AstNode | null | undefined): import('./types.js').TypeRef | undefined {
  if (!typeNode) {
    return undefined
  }

  const node = typeNode.type === 'TSTypeAnnotation' ? typeNode.typeAnnotation : typeNode

  if (!node) {
    return undefined
  }

  switch (node.type) {
    case 'TSVoidKeyword':
      return { kind: 'void' }
    case 'TSNullKeyword':
      return { kind: 'null' }
    case 'TSStringKeyword':
      return { kind: 'primitive', type: 'string' }
    case 'TSNumberKeyword':
      return { kind: 'primitive', type: 'number' }
    case 'TSBooleanKeyword':
      return { kind: 'primitive', type: 'boolean' }
    case 'TSArrayType':
      return typeNodeToRef(node.elementType)
        ? { kind: 'array', element: typeNodeToRef(node.elementType)! }
        : undefined
    case 'TSUnionType': {
      const members = node.types
        .map((member: AstNode) => typeNodeToRef(member))
        .filter((member: import('./types.js').TypeRef | undefined): member is import('./types.js').TypeRef => member !== undefined)

      if (members.length === 0) {
        return undefined
      }

      if (members.length === 1) {
        return members[0]
      }

      return { kind: 'union', members }
    }
    case 'TSTypeReference': {
      const name = getIdentifierName(node.typeName)
      if (!name) {
        return undefined
      }

      if (name === 'Array' && node.typeArguments?.params?.[0]) {
        const element = typeNodeToRef(node.typeArguments.params[0])
        return element ? { kind: 'array', element } : undefined
      }

      const typeArguments = (node.typeArguments?.params ?? [])
        .map((param: AstNode) => typeNodeToRef(param))
        .filter(
          (param: import('./types.js').TypeRef | undefined): param is import('./types.js').TypeRef =>
            param !== undefined,
        )

      return {
        kind: 'reference',
        name,
        ...(typeArguments.length > 0 ? { typeArguments } : {}),
      }
    }
    default:
      return undefined
  }
}
