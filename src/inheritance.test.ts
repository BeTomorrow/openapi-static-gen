import assert from 'node:assert/strict'
import { test } from 'node:test'
import { generateOpenApiFromControllers } from './generate.js'
import { SchemaRegistry } from './schema-registry.js'
import { fixtureConfigPath, fixtureRoot, fixtureSrcPath } from '../test/helpers/fixtures.js'

test('SchemaRegistry emits allOf for class extends', () => {
  const registry = new SchemaRegistry(fixtureRoot)

  registry.resolveEntryTypes([
    {
      name: 'DetailedSessionDto',
      fromFile: fixtureSrcPath('sessions/dto/detailed-session.dto.ts'),
    },
  ])

  const schema = registry.getSchemas().DetailedSessionDto
  assert.ok(schema?.allOf)
  assert.equal(schema.allOf?.[0]?.$ref, '#/components/schemas/SessionDto')

  const ownSchema = schema.allOf?.find((part) => part.properties?.film)
  assert.ok(ownSchema)
  assert.ok(ownSchema?.properties?.cinema)
  assert.equal(ownSchema?.properties?.id, undefined)
})

test('SchemaRegistry emits allOf for empty class extends', () => {
  const registry = new SchemaRegistry(fixtureRoot)

  registry.resolveEntryTypes([
    {
      name: 'AmbiguousCompleteOrderErrorDto',
      fromFile: fixtureSrcPath('order/dto/error/ambiguous-complete-order-error.dto.ts'),
    },
  ])

  const schema = registry.getSchemas().AmbiguousCompleteOrderErrorDto
  assert.equal(schema?.$ref, '#/components/schemas/CompleteOrderErrorDto')
})

test('SchemaRegistry emits allOf for interface extends', () => {
  const registry = new SchemaRegistry(fixtureRoot)

  registry.resolveEntryTypes([
    {
      name: 'DetailedSessionDtoProps',
      fromFile: fixtureSrcPath('sessions/dto/detailed-session.dto.ts'),
    },
  ])

  const schema = registry.getSchemas().DetailedSessionDtoProps
  assert.ok(schema?.allOf)
  assert.equal(schema.allOf?.[0]?.$ref, '#/components/schemas/SessionDtoProps')

  const ownSchema = schema.allOf?.find((part) => part.properties?.film)
  assert.ok(ownSchema)
  assert.equal(ownSchema?.properties?.id, undefined)
})

test('generateOpenApiFromControllers uses allOf for extended request DTOs', () => {
  const document = generateOpenApiFromControllers({
    projectRoot: fixtureRoot,
    outputFile: 'specs/generated/openapi.json',
    configPath: fixtureConfigPath,
  })

  const newCinemaOrder = document.components.schemas.NewCinemaOrderDto
  assert.ok(newCinemaOrder?.allOf)
  assert.equal(newCinemaOrder.allOf?.[0]?.$ref, '#/components/schemas/NewOrderDto')
  assert.ok(newCinemaOrder.allOf?.some((part) => part.properties?.cinemaId))
  assert.equal(newCinemaOrder.allOf?.some((part) => part.properties?.sessions), true)
  assert.equal(newCinemaOrder.properties, undefined)
})

test('SchemaRegistry merges intersection type aliases into object properties', () => {
  const registry = new SchemaRegistry(fixtureRoot)

  registry.resolveEntryTypes([
    {
      name: 'LegalDocumentData',
      fromFile: fixtureSrcPath('legal/legal.types.ts'),
    },
  ])

  const schema = registry.getSchemas().LegalDocumentData
  assert.equal(schema?.type, 'object')
  assert.ok(schema?.properties?.metaData)
  assert.ok(schema?.properties?.title)
  assert.equal(schema?.properties?.title?.type, 'string')
  assert.ok(schema?.properties?.privacy_policy)
  assert.ok(schema?.properties?.legal_notice)
  assert.ok(schema?.properties?.terms_of_sales)
  assert.ok(schema?.properties?.terms_of_service)
  assert.deepEqual(schema?.required, ['metaData', 'title'])
})

test('SchemaRegistry resolves mapped types with union key constraints', () => {
  const registry = new SchemaRegistry(fixtureRoot)

  registry.resolveEntryTypes([
    {
      name: 'DocumentRecord',
      fromFile: fixtureSrcPath('legal/legal.types.ts'),
    },
  ])

  const schema = registry.getSchemas().DocumentRecord
  assert.equal(schema?.type, 'object')
  assert.ok(schema?.properties?.privacy_policy)
  assert.ok(schema?.properties?.legal_notice)
  assert.equal(schema?.required, undefined)
})
