import path from 'node:path'
import { fileURLToPath } from 'node:url'

const helpersDir = path.dirname(fileURLToPath(import.meta.url))

export const fixtureRoot = path.resolve(helpersDir, '../fixtures/sample-api')

export function fixturePath(...segments: string[]): string {
  return path.join(fixtureRoot, ...segments)
}

export const fixtureConfigPath = fixturePath('openapi-gen.config.json')

export function fixtureSrcPath(...segments: string[]): string {
  return fixturePath('src', ...segments)
}

export function fixtureRelativeSrc(...segments: string[]): string {
  return path.join('src', ...segments)
}
