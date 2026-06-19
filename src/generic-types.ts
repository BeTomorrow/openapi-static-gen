import type { AstNode } from './ast.js'
import type { TypeRef } from './types.js'

export function getTypeParameterNames(classNode: {
  typeParameters?: { params?: Array<{ name?: { name?: string } }> }
}): string[] {
  return (classNode.typeParameters?.params ?? [])
    .map((param) => param.name?.name)
    .filter((name): name is string => Boolean(name))
}

export function typeRefToInstantiationKey(typeRef: TypeRef): string {
  switch (typeRef.kind) {
    case 'reference': {
      if (!typeRef.typeArguments || typeRef.typeArguments.length === 0) {
        return typeRef.name
      }

      const args = typeRef.typeArguments.map(typeRefToInstantiationKey).join('_')
      return `${typeRef.name}_${args}`
    }
    case 'array':
      return `Array_${typeRefToInstantiationKey(typeRef.element)}`
    case 'union':
      return typeRef.members.map(typeRefToInstantiationKey).join('_')
    case 'primitive':
      return typeRef.type
    case 'inline':
      return 'inline'
    case 'void':
      return 'void'
    case 'null':
      return 'null'
  }
}

export function buildGenericSchemaName(baseName: string, typeArguments: TypeRef[]): string {
  if (typeArguments.length === 0) {
    return baseName
  }

  const argsKey = typeArguments.map(typeRefToInstantiationKey).join('_')
  return `${baseName}_${argsKey}`
}

export function typeArgumentsFromAst(
  typeArgumentsNode: { params?: AstNode[] } | null | undefined,
  typeNodeToRef: (node: AstNode | null | undefined) => TypeRef | undefined,
): TypeRef[] {
  return (typeArgumentsNode?.params ?? [])
    .map((param) => typeNodeToRef(param))
    .filter((typeRef): typeRef is TypeRef => typeRef !== undefined)
}
