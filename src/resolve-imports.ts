import { existsSync } from 'node:fs'
import path from 'node:path'
import type { AstNode } from './ast.js'
import { getIdentifierName } from './ast.js'
import { parseTypeScriptFile } from './parse-file.js'
import { resolveTsconfigPath } from './tsconfig-paths.js'

export type ImportBinding = {
  localName: string
  importedName: string
  sourcePath: string
}

function normalizeImportSpecifier(specifier: string): string {
  return specifier.endsWith('.js') ? specifier.slice(0, -3) : specifier
}

export function resolveModulePath(specifier: string, fromFile: string, projectRoot: string): string | null {
  const normalizedSpecifier = normalizeImportSpecifier(specifier)

  if (normalizedSpecifier.startsWith('src/')) {
    const candidate = path.join(projectRoot, `${normalizedSpecifier}.ts`)
    if (existsSync(candidate)) {
      return candidate
    }

    const indexCandidate = path.join(projectRoot, normalizedSpecifier, 'index.ts')
    if (existsSync(indexCandidate)) {
      return indexCandidate
    }

    return null
  }

  if (normalizedSpecifier.startsWith('.')) {
    const candidate = path.resolve(path.dirname(fromFile), `${normalizedSpecifier}.ts`)
    if (existsSync(candidate)) {
      return candidate
    }

    const indexCandidate = path.resolve(path.dirname(fromFile), normalizedSpecifier, 'index.ts')
    if (existsSync(indexCandidate)) {
      return indexCandidate
    }

    return null
  }

  return resolveTsconfigPath(normalizedSpecifier, projectRoot)
}

export function collectImports(filePath: string, projectRoot: string): ImportBinding[] {
  const { program } = parseTypeScriptFile(filePath)
  const bindings: ImportBinding[] = []

  for (const node of program.body as AstNode[]) {
    if (node.type !== 'ImportDeclaration' || typeof node.source?.value !== 'string') {
      continue
    }

    const sourcePath = resolveModulePath(node.source.value, filePath, projectRoot)
    if (!sourcePath) {
      continue
    }

    for (const specifier of node.specifiers ?? []) {
      if (specifier.type === 'ImportSpecifier') {
        const importedName = getIdentifierName(specifier.imported) ?? getIdentifierName(specifier.local)
        const localName = getIdentifierName(specifier.local) ?? importedName
        if (importedName && localName) {
          bindings.push({ localName, importedName, sourcePath })
        }
      }

      if (specifier.type === 'ImportDefaultSpecifier') {
        const localName = getIdentifierName(specifier.local)
        if (localName) {
          bindings.push({ localName, importedName: 'default', sourcePath })
        }
      }
    }
  }

  return bindings
}

function findLocalDeclaration(programBody: AstNode[], typeName: string): AstNode | null {
  for (const node of programBody) {
    if (node.type === 'ExportNamedDeclaration' && node.declaration) {
      const declName = getIdentifierName(node.declaration.id)
      if (declName === typeName) {
        return node.declaration
      }
    }

    if (node.type === 'TSEnumDeclaration' && getIdentifierName(node.id) === typeName) {
      return node
    }

    if (node.type === 'ExportNamedDeclaration' && node.declaration?.type === 'VariableDeclaration') {
      for (const declarator of node.declaration.declarations ?? []) {
        if (getIdentifierName(declarator.id) === typeName) {
          return declarator
        }
      }
    }

    if (node.type === 'VariableDeclaration') {
      for (const declarator of node.declarations ?? []) {
        if (getIdentifierName(declarator.id) === typeName) {
          return declarator
        }
      }
    }

    if (
      (node.type === 'ClassDeclaration' ||
        node.type === 'TSInterfaceDeclaration' ||
        node.type === 'TSTypeAliasDeclaration') &&
      getIdentifierName(node.id) === typeName
    ) {
      return node
    }
  }

  return null
}

export function resolveTypeSource(
  typeName: string,
  fromFile: string,
  projectRoot: string,
): { filePath: string; exportedName: string } | null {
  const { program } = parseTypeScriptFile(fromFile)
  const local = findLocalDeclaration(program.body as AstNode[], typeName)

  if (local) {
    return { filePath: fromFile, exportedName: typeName }
  }

  const imports = collectImports(fromFile, projectRoot)
  const binding = imports.find((item) => item.localName === typeName)
  if (!binding) {
    return null
  }

  return { filePath: binding.sourcePath, exportedName: binding.importedName }
}
