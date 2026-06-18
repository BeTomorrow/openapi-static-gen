import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { enumDeclarationToSchema, resolveConstValues } from './const-enums.js'
import { parseTypeScriptFile } from './parse-file.js'
import { SchemaRegistry } from './schema-registry.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(currentDir, '../../back')

test('enumDeclarationToSchema extracts string enum members', () => {
  const { program } = parseTypeScriptFile(path.join(projectRoot, 'src/order/enum/order-type.enum.ts'))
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
    path.join(projectRoot, 'src/vista-connect/dto/v2/order/request/SetCustomerDetailsRequest.ts'),
  )

  assert.deepEqual(values, ['F', 'M', 'O', ''])
})

test('SchemaRegistry resolves enum and const-derived type aliases', () => {
  const registry = new SchemaRegistry(projectRoot)

  registry.resolveEntryTypes([
    {
      name: 'OrderType',
      fromFile: path.join(projectRoot, 'src/order/dto/order.dto.ts'),
    },
    {
      name: 'Gender',
      fromFile: path.join(projectRoot, 'src/vista-connect/dto/v2/order/request/SetCustomerDetailsRequest.ts'),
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
  const registry = new SchemaRegistry(projectRoot)

  registry.resolveEntryTypes([
    {
      name: 'CurrencyType',
      fromFile: path.join(projectRoot, 'src/order/dto/order.dto.ts'),
    },
  ])

  assert.deepEqual(registry.getSchemas().CurrencyType, {
    type: 'string',
    enum: ['EUR', 'XPF'],
  })
})
