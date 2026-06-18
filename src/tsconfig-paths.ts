import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

type PathMapping = {
  pattern: string
  prefix: string
  suffix: string
  targets: string[]
}

type TsconfigPaths = {
  baseUrl: string
  mappings: PathMapping[]
}

const cache = new Map<string, TsconfigPaths>()

function resolvePhysicalPath(basePath: string): string | null {
  const tsPath = `${basePath}.ts`
  if (existsSync(tsPath)) {
    return tsPath
  }

  const indexPath = path.join(basePath, 'index.ts')
  if (existsSync(indexPath)) {
    return indexPath
  }

  return null
}

function loadTsconfigPaths(projectRoot: string): TsconfigPaths {
  const cached = cache.get(projectRoot)
  if (cached) {
    return cached
  }

  const tsconfigPath = path.join(projectRoot, 'tsconfig.json')
  if (!existsSync(tsconfigPath)) {
    const empty: TsconfigPaths = { baseUrl: projectRoot, mappings: [] }
    cache.set(projectRoot, empty)
    return empty
  }

  const config = JSON.parse(readFileSync(tsconfigPath, 'utf8')) as {
    compilerOptions?: {
      baseUrl?: string
      paths?: Record<string, string[]>
    }
  }

  const baseUrl = path.resolve(projectRoot, config.compilerOptions?.baseUrl ?? '.')
  const paths = config.compilerOptions?.paths ?? {}

  const mappings = Object.entries(paths).map(([pattern, targets]) => {
    const starIndex = pattern.indexOf('*')
    if (starIndex === -1) {
      return { pattern, prefix: pattern, suffix: '', targets }
    }

    return {
      pattern,
      prefix: pattern.slice(0, starIndex),
      suffix: pattern.slice(starIndex + 1),
      targets,
    }
  })

  mappings.sort((left, right) => right.prefix.length - left.prefix.length)

  const loaded: TsconfigPaths = { baseUrl, mappings }
  cache.set(projectRoot, loaded)
  return loaded
}

export function resolveTsconfigPath(specifier: string, projectRoot: string): string | null {
  const { baseUrl, mappings } = loadTsconfigPaths(projectRoot)

  for (const mapping of mappings) {
    if (!mapping.pattern.includes('*')) {
      if (specifier !== mapping.pattern) {
        continue
      }

      for (const target of mapping.targets) {
        const resolved = resolvePhysicalPath(path.join(baseUrl, target))
        if (resolved) {
          return resolved
        }
      }

      continue
    }

    if (!specifier.startsWith(mapping.prefix) || !specifier.endsWith(mapping.suffix)) {
      continue
    }

    const matched = specifier.slice(mapping.prefix.length, specifier.length - mapping.suffix.length)
    for (const target of mapping.targets) {
      const targetPath = target.replace('*', matched)
      const resolved = resolvePhysicalPath(path.join(baseUrl, targetPath))
      if (resolved) {
        return resolved
      }
    }
  }

  return null
}
