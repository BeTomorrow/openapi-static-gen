import assert from 'node:assert/strict'
import { test } from 'node:test'
import { enumDeclarationToSchema, resolveConstValues } from './const-enums.js'
import { parseTypeScriptFile } from './parse-file.js'
import { SchemaRegistry } from './schema-registry.js'
import { fixtureRoot, fixtureSrcPath } from '../test/helpers/fixtures.js'

test('enumDeclarationToSchema extracts string enum members', () => {
  const { program } = parseTypeScriptFile(fixtureSrcPath('order/enum/order-type.enum.ts'))
  const enumNode = (program.body as { declaration?: { type: string; members?: unknown[] } }[]).find(
    (node) => node.declaration?.type === 'TSEnumDeclaration',
  )?.declaration

  assert.ok(enumNode)
  assert.deepEqual(enumDeclarationToSchema(enumNode as never), {
    type: 'string',
    enum: ['CINEMA_SESSIONS', 'TOKEN_CARD', 'SEASON_PASS', 'UGC'],
  })
})

test('resolveConstValues reads exported as const arrays', () => {
  const values = resolveConstValues(
    'gender',
    fixtureSrcPath('integration/dto/set-customer-details.request.ts'),
  )

  assert.deepEqual(values, ['F', 'M', 'O', ''])
})

test('SchemaRegistry resolves enum and const-derived type aliases', () => {
  const registry = new SchemaRegistry(fixtureRoot)

  registry.resolveEntryTypes([
    {
      name: 'OrderType',
      fromFile: fixtureSrcPath('order/dto/order.dto.ts'),
    },
    {
      name: 'Gender',
      fromFile: fixtureSrcPath('integration/dto/set-customer-details.request.ts'),
    },
  ])

  assert.deepEqual(registry.getSchemas().OrderType, {
    type: 'string',
    enum: ['CINEMA_SESSIONS', 'TOKEN_CARD', 'SEASON_PASS', 'UGC'],
  })
  assert.deepEqual(registry.getSchemas().Gender, {
    type: 'string',
    enum: ['F', 'M', 'O', ''],
  })
})

test('SchemaRegistry resolves enums imported via tsconfig path aliases', () => {
  const registry = new SchemaRegistry(fixtureRoot)

  registry.resolveEntryTypes([
    {
      name: 'CurrencyType',
      fromFile: fixtureSrcPath('order/dto/order.dto.ts'),
    },
  ])

  assert.deepEqual(registry.getSchemas().CurrencyType, {
    type: 'string',
    enum: ['EUR', 'XPF'],
  })
})
