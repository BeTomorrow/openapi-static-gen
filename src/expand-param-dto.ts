import type { AstNode } from './ast.js'
import { getIdentifierName } from './ast.js'
import { parseTypeScriptFile } from './parse-file.js'
import { resolveTypeSource } from './resolve-imports.js'
import type { OpenApiParameter } from './types.js'

function collectPropertyNames(node: AstNode): string[] {
  const properties: string[] = []

  if (node.type === 'ClassDeclaration') {
    for (const member of node.body?.body ?? []) {
      if (member.type === 'PropertyDefinition') {
        const name = getIdentifierName(member.key)
        if (name) {
          properties.push(name)
        }
      }
    }
  }

  if (node.type === 'TSInterfaceDeclaration') {
    for (const member of node.body?.body ?? []) {
      if (member.type === 'TSPropertySignature') {
        const name = getIdentifierName(member.key)
        if (name) {
          properties.push(name)
        }
      }
    }
  }

  if (node.type === 'TSTypeAliasDeclaration' && node.typeAnnotation?.type === 'TSTypeLiteral') {
    for (const member of node.typeAnnotation.members ?? []) {
      if (member.type === 'TSPropertySignature') {
        const name = getIdentifierName(member.key)
        if (name) {
          properties.push(name)
        }
      }
    }
  }

  return properties
}

export function expandParamDtoProperties(
  typeName: string,
  fromFile: string,
  projectRoot: string,
): OpenApiParameter[] {
  const source = resolveTypeSource(typeName, fromFile, projectRoot)
  if (!source) {
    return []
  }

  const { program } = parseTypeScriptFile(source.filePath)

  for (const node of program.body as AstNode[]) {
    if (node.type === 'ExportNamedDeclaration' && node.declaration) {
      if (getIdentifierName(node.declaration.id) === source.exportedName) {
        return collectPropertyNames(node.declaration).map((name) => ({
          name,
          in: 'path' as const,
          required: true,
          schema: { type: 'string' },
        }))
      }
    }

    if (
      (node.type === 'ClassDeclaration' ||
        node.type === 'TSInterfaceDeclaration' ||
        node.type === 'TSTypeAliasDeclaration') &&
      getIdentifierName(node.id) === source.exportedName
    ) {
      return collectPropertyNames(node).map((name) => ({
        name,
        in: 'path' as const,
        required: true,
        schema: { type: 'string' },
      }))
    }
  }

  return []
}
