import { readdirSync } from 'node:fs'
import path from 'node:path'

export function discoverControllerFiles(sourceRoot: string): string[] {
  const absoluteSourceRoot = path.resolve(sourceRoot)
  const controllers: string[] = []

  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const entryPath = path.join(directory, entry.name)

      if (entry.isDirectory()) {
        walk(entryPath)
        continue
      }

      if (entry.isFile() && entry.name.endsWith('.controller.ts')) {
        controllers.push(entryPath)
      }
    }
  }

  walk(absoluteSourceRoot)
  return controllers.sort()
}
