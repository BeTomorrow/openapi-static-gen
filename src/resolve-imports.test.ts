import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { resolveModulePath, resolveTypeSource } from './resolve-imports.js'
import { resolveTsconfigPath } from './tsconfig-paths.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(currentDir, '../../back')

test('resolveTsconfigPath maps @configuration/* imports', () => {
  const resolved = resolveTsconfigPath('@configuration/static/static-types', projectRoot)

  assert.equal(resolved, path.join(projectRoot, 'src/configuration/static/static-types.ts'))
})

test('resolveModulePath resolves path aliases from tsconfig', () => {
  const fromFile = path.join(projectRoot, 'src/order/dto/order.dto.ts')
  const resolved = resolveModulePath('@configuration/static/static-types', fromFile, projectRoot)

  assert.equal(resolved, path.join(projectRoot, 'src/configuration/static/static-types.ts'))
})

test('resolveTypeSource finds CurrencyType via @configuration path alias', () => {
  const fromFile = path.join(projectRoot, 'src/order/dto/order.dto.ts')
  const source = resolveTypeSource('CurrencyType', fromFile, projectRoot)

  assert.deepEqual(source, {
    filePath: path.join(projectRoot, 'src/configuration/static/static-types.ts'),
    exportedName: 'CurrencyType',
  })
})
