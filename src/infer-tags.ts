import path from 'node:path'
import type { OpenApiGenConfig } from './config.js'

export function inferTagsFromControllerPath(
  controllerPath: string,
  projectRoot: string,
  config: OpenApiGenConfig = {},
): string[] {
  const relativePath = path.relative(path.join(projectRoot, 'src'), controllerPath)
  const topLevelFolder = relativePath.split(path.sep)[0] ?? 'api'
  const tagMap = config.tagsBySourceFolder ?? {}

  return [tagMap[topLevelFolder] ?? topLevelFolder]
}
