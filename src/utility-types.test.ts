import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { generateOpenApiFromControllers } from './generate.js'
import { SchemaRegistry } from './schema-registry.js'
import { applyOmit, applyPartial, applyPick, extractUnionLiteralKeys } from './utility-types.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(currentDir, '../../back')
const configPath = 'openapi-gen.config.json'

test('extractUnionLiteralKeys reads union and single literal keys', () => {
  assert.deepEqual(
    extractUnionLiteralKeys({
      type: 'TSLiteralType',
      literal: { type: 'Literal', value: 'id' },
    }),
    ['id'],
  )
  assert.deepEqual(
    extractUnionLiteralKeys({
      type: 'TSUnionType',
      types: [
        { type: 'TSLiteralType', literal: { type: 'Literal', value: 'id' } },
        { type: 'TSLiteralType', literal: { type: 'Literal', value: 'name' } },
      ],
    }),
    ['id', 'name'],
  )
})

test('applyPick and applyPartial transform object schemas', () => {
  const base = {
    type: 'object',
    properties: {
      id: { type: 'string' },
      name: { type: 'string' },
      slug: { type: 'string' },
    },
    required: ['id', 'name'],
  } as const

  assert.deepEqual(applyPick(base, ['id', 'name']), {
    type: 'object',
    properties: {
      id: { type: 'string' },
      name: { type: 'string' },
    },
    required: ['id', 'name'],
  })

  assert.deepEqual(applyPartial(base), {
    type: 'object',
    properties: base.properties,
  })

  assert.deepEqual(applyOmit(base, ['slug']), {
    type: 'object',
    properties: {
      id: { type: 'string' },
      name: { type: 'string' },
    },
    required: ['id', 'name'],
  })
})

test('SchemaRegistry resolves Pick and Partial type aliases', () => {
  const registry = new SchemaRegistry(projectRoot)
  const cinemaDtoFile = path.join(projectRoot, 'src/cinemas/dto/cinema.dto.ts')

  registry.resolveEntryTypes([
    { name: 'CinemaMinimalDtoProps', fromFile: cinemaDtoFile },
    { name: 'CinemaDtoProps', fromFile: cinemaDtoFile },
  ])

  assert.deepEqual(registry.getSchemas().CinemaMinimalDtoProps, {
    type: 'object',
    properties: {
      id: { type: 'string' },
      name: { type: 'string' },
    },
    required: ['id', 'name'],
  })

  registry.resolveEntryTypes([
    {
      name: 'ScheduledFilmDtoProps',
      fromFile: path.join(projectRoot, 'src/sessions/dto/scheduled-film.dto.ts'),
    },
  ])

  const nextSession = registry.getSchemas().ScheduledFilmDtoProps?.allOf?.find(
    (part) => part.properties?.nextSessionDateByCinema,
  )
  assert.deepEqual(nextSession?.properties?.nextSessionDateByCinema, {
    type: 'object',
    additionalProperties: { type: 'string' },
  })
})

test('SchemaRegistry resolves ReadonlyArray and Record<string, unknown> on DTOs', () => {
  const registry = new SchemaRegistry(projectRoot)

  registry.resolveEntryTypes([
    {
      name: 'PaymentIntentDto',
      fromFile: path.join(projectRoot, 'src/stripe/dto/payment-intent.dto.ts'),
    },
  ])

  assert.deepEqual(registry.getSchemas().PaymentIntentDto?.properties?.metadata, {
    type: 'object',
    additionalProperties: true,
  })
})

test('generateOpenApiFromControllers keeps Record properties on extended DTOs', () => {
  const document = generateOpenApiFromControllers({
    projectRoot,
    outputFile: 'specs/generated/openapi.json',
    configPath,
  })

  const scheduledFilm = document.components.schemas.ScheduledFilmDto
  const ownPart = scheduledFilm?.allOf?.find((part) => part.properties?.nextSessionDateByCinema)
  assert.deepEqual(ownPart?.properties?.nextSessionDateByCinema, {
    type: 'object',
    additionalProperties: { type: 'string' },
  })
})
