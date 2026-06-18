import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { generateOpenApiFromControllers } from './generate.js'
import {
  resolveOpenApiSpecVersion,
  serializeOpenApiDocument,
  serializeSchemaForOpenApiVersion,
} from './openapi-version.js'
import type { OpenApiDocument } from './types.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(currentDir, '../../back')
const configPath = 'openapi-gen.config.json'

test('resolveOpenApiSpecVersion defaults to 3.0.0', () => {
  assert.equal(resolveOpenApiSpecVersion({}), '3.0.0')
  assert.equal(resolveOpenApiSpecVersion({ openApiVersion: '3.1' }), '3.1.0')
})

test('serializeSchemaForOpenApiVersion converts nullable primitives for 3.1', () => {
  assert.deepEqual(serializeSchemaForOpenApiVersion({ type: 'string', nullable: true }, '3.1.0'), {
    type: ['string', 'null'],
  })

  assert.deepEqual(serializeSchemaForOpenApiVersion({ nullable: true }, '3.1.0'), {
    type: 'null',
  })

  assert.deepEqual(
    serializeSchemaForOpenApiVersion(
      { allOf: [{ $ref: '#/components/schemas/UserDto' }], nullable: true },
      '3.1.0',
    ),
    {
      anyOf: [{ $ref: '#/components/schemas/UserDto' }, { type: 'null' }],
    },
  )
})

test('serializeSchemaForOpenApiVersion leaves 3.0 schemas unchanged', () => {
  const schema = { type: 'string', nullable: true }
  assert.deepEqual(serializeSchemaForOpenApiVersion(schema, '3.0.0'), schema)
})

test('generateOpenApiFromControllers emits OpenAPI 3.1 when configured', () => {
  const document = generateOpenApiFromControllers({
    projectRoot,
    outputFile: 'specs/generated/openapi.json',
    configPath,
    config: { openApiVersion: '3.1' },
  })

  assert.equal(document.openapi, '3.1.0')
  assert.equal(document.jsonSchemaDialect, 'https://spec.openapis.org/oas/3.1/dialect')
  assert.equal(document.components.schemas.SessionDto?.properties?.globalEventId?.nullable, undefined)
  assert.deepEqual(document.components.schemas.SessionDto?.properties?.globalEventId?.type, [
    'string',
    'null',
  ])

  const nullResponse = document.paths['/users/me']?.delete?.responses['204']?.content?.[
    'application/json'
  ]?.schema
  assert.deepEqual(nullResponse, { type: 'null' })
})

test('serializeOpenApiDocument converts nested component and response schemas', () => {
  const document: OpenApiDocument = {
    openapi: '3.1.0',
    info: { title: 'Test', version: 'generated' },
    paths: {
      '/items': {
        get: {
          tags: ['test'],
          parameters: [
            {
              name: 'filter',
              in: 'query',
              schema: { type: 'string', nullable: true },
            },
          ],
          responses: {
            '200': {
              description: 'ok',
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      label: { type: 'string', nullable: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    components: {
      schemas: {
        Item: {
          type: 'object',
          properties: {
            note: { type: 'string', nullable: true },
          },
        },
      },
    },
  }

  const serialized = serializeOpenApiDocument(document, '3.1.0')

  assert.deepEqual(serialized.components.schemas.Item?.properties?.note?.type, ['string', 'null'])
  assert.deepEqual(
    serialized.paths['/items']?.get?.parameters?.[0]?.schema?.type,
    ['string', 'null'],
  )
  assert.deepEqual(
    serialized.paths['/items']?.get?.responses['200']?.content?.['application/json']?.schema
      ?.properties?.label?.type,
    ['string', 'null'],
  )
})
