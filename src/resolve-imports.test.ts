import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolveModulePath, resolveTypeSource } from './resolve-imports.js'
import { resolveTsconfigPath } from './tsconfig-paths.js'
import { fixtureRoot, fixtureSrcPath } from '../test/helpers/fixtures.js'

test('resolveTsconfigPath maps @config/* imports', () => {
  const resolved = resolveTsconfigPath('@config/static-types', fixtureRoot)

  assert.equal(resolved, fixtureSrcPath('config/static-types.ts'))
})

test('resolveModulePath resolves path aliases from tsconfig', () => {
  const fromFile = fixtureSrcPath('order/dto/order.dto.ts')
  const resolved = resolveModulePath('@config/static-types', fromFile, fixtureRoot)

  assert.equal(resolved, fixtureSrcPath('config/static-types.ts'))
})

test('resolveTypeSource finds CurrencyType via @config path alias', () => {
  const fromFile = fixtureSrcPath('order/dto/order.dto.ts')
  const source = resolveTypeSource('CurrencyType', fromFile, fixtureRoot)

  assert.deepEqual(source, {
    filePath: fixtureSrcPath('config/static-types.ts'),
    exportedName: 'CurrencyType',
  })
})
