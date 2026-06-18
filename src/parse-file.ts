import { readFileSync, existsSync } from 'node:fs'
import { parseSync } from 'oxc-parser'
import type { ParsedFile } from './types.js'

const parseCache = new Map<string, ParsedFile>()

export function parseTypeScriptFile(filePath: string): ParsedFile {
  const cached = parseCache.get(filePath)
  if (cached) {
    return cached
  }

  if (!existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`)
  }

  const source = readFileSync(filePath, 'utf8')
  const { program, comments, errors } = parseSync(filePath, source)

  if (errors.length > 0) {
    const messages = errors.map((error) => error.message).join('\n')
    throw new Error(`Failed to parse ${filePath}:\n${messages}`)
  }

  const parsed: ParsedFile = { path: filePath, program, comments, source }
  parseCache.set(filePath, parsed)
  return parsed
}

export function clearParseCache(): void {
  parseCache.clear()
}
