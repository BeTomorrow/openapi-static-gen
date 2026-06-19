import assert from 'node:assert/strict'
import { test } from 'node:test'
import { typeNodeToRef } from './ast.js'
import { generateOpenApiFromController } from './generate.js'
import { buildGenericSchemaName, typeRefToInstantiationKey } from './generic-types.js'
import { fixtureConfigPath, fixtureRelativeSrc, fixtureRoot } from '../test/helpers/fixtures.js'

test('typeNodeToRef preserves generic type arguments', () => {
  const typeRef = typeNodeToRef({
    type: 'TSTypeReference',
    typeName: { type: 'Identifier', name: 'CollectionDto' },
    typeArguments: {
      params: [
        {
          type: 'TSTypeReference',
          typeName: { type: 'Identifier', name: 'CinemaGroupDto' },
        },
      ],
    },
  })

  assert.deepEqual(typeRef, {
    kind: 'reference',
    name: 'CollectionDto',
    typeArguments: [{ kind: 'reference', name: 'CinemaGroupDto' }],
  })
})

test('buildGenericSchemaName encodes type argument keys', () => {
  assert.equal(
    buildGenericSchemaName('CollectionDto', [{ kind: 'reference', name: 'CinemaGroupDto' }]),
    'CollectionDto_CinemaGroupDto',
  )
  assert.equal(
    typeRefToInstantiationKey({
      kind: 'array',
      element: { kind: 'primitive', type: 'string' },
    }),
    'Array_string',
  )
})

test('generateOpenApiFromController instantiates CollectionDto<CinemaGroupDto>', () => {
  const document = generateOpenApiFromController({
    projectRoot: fixtureRoot,
    controllerFile: fixtureRelativeSrc('cinemas/cinema-groups.controller.ts'),
    outputFile: 'specs/generated/cinema-groups.openapi.json',
    configPath: fixtureConfigPath,
    title: 'Cinema groups API',
  })

  const collectionSchema = document.components.schemas.CollectionDto_CinemaGroupDto
  assert.ok(collectionSchema)
  assert.equal(collectionSchema.properties?.data?.type, 'array')
  assert.equal(
    collectionSchema.properties?.data?.items?.$ref,
    '#/components/schemas/CinemaGroupDto',
  )
  assert.ok(collectionSchema.required?.includes('data'))
  assert.equal(document.components.schemas.CollectionDto, undefined)

  const operation = document.paths['/cinema-groups']?.get
  assert.equal(
    operation?.responses['200']?.content?.['application/json']?.schema?.$ref,
    '#/components/schemas/CollectionDto_CinemaGroupDto',
  )
})

test('generateOpenApiFromController instantiates CollectionDto union items for search', () => {
  const document = generateOpenApiFromController({
    projectRoot: fixtureRoot,
    controllerFile: fixtureRelativeSrc('search/search.controller.ts'),
    outputFile: 'specs/generated/search.openapi.json',
    configPath: fixtureConfigPath,
    title: 'Search API',
  })

  const collectionSchema = document.components.schemas.CollectionDto_EventCardDto_FilmCardDto
  assert.ok(collectionSchema)
  assert.ok(collectionSchema.properties?.data?.items?.oneOf)
  assert.equal(collectionSchema.properties?.data?.items?.oneOf?.length, 2)
})

test('generateOpenApiFromController instantiates ItemGenreDto extends TaxonomyDto<string[]>', () => {
  const document = generateOpenApiFromController({
    projectRoot: fixtureRoot,
    controllerFile: fixtureRelativeSrc('catalog/catalog-genres.controller.ts'),
    outputFile: 'specs/generated/catalog-genres.openapi.json',
    configPath: fixtureConfigPath,
    title: 'Catalog genres API',
  })

  const taxonomySchema = document.components.schemas.TaxonomyDto_Array_string
  assert.ok(taxonomySchema)
  assert.equal(taxonomySchema.properties?.data?.type, 'array')
  assert.equal(taxonomySchema.properties?.data?.items?.type, 'string')

  const genreSchema = document.components.schemas.ItemGenreDto
  assert.ok(genreSchema)
  assert.equal(genreSchema.$ref, '#/components/schemas/TaxonomyDto_Array_string')
})
