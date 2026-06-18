import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULT_SPECTRAL_RULESET,
  formatLintResults,
  lintOpenApiDocument,
  summarizeLintResults,
} from './spectral-lint.js'

const minimalDocument = {
  openapi: '3.0.0',
  info: { title: 'Test API', version: '1.0.0' },
  paths: {
    '/items/{id}': {
      get: {
        operationId: 'getItem',
        tags: ['items'],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'OK' } },
      },
    },
  },
}

test('DEFAULT_SPECTRAL_RULESET enforces unique operationIds', () => {
  assert.equal(DEFAULT_SPECTRAL_RULESET.rules?.['operation-operationId-unique'], 'error')
})

test('lintOpenApiDocument passes a valid minimal document', async () => {
  const summary = await lintOpenApiDocument(minimalDocument, {
    projectRoot: process.cwd(),
  })

  assert.equal(summary.errorCount, 0)
})

test('lintOpenApiDocument reports duplicate operationIds', async () => {
  const document = {
    ...minimalDocument,
    paths: {
      '/a': {
        get: {
          operationId: 'duplicate',
          tags: ['items'],
          responses: { '200': { description: 'OK' } },
        },
      },
      '/b': {
        get: {
          operationId: 'duplicate',
          tags: ['items'],
          responses: { '200': { description: 'OK' } },
        },
      },
    },
  }

  const summary = await lintOpenApiDocument(document, { projectRoot: process.cwd() })

  assert.ok(summary.errorCount > 0)
  assert.ok(summary.results.some((result) => result.code === 'operation-operationId-unique'))
})

test('lintOpenApiDocument warns when an operation has no tags', async () => {
  const document = {
    ...minimalDocument,
    paths: {
      '/items': {
        get: {
          operationId: 'listItems',
          responses: { '200': { description: 'OK' } },
        },
      },
    },
  }

  const summary = await lintOpenApiDocument(document, { projectRoot: process.cwd() })

  assert.equal(summary.errorCount, 0)
  assert.ok(summary.warningCount > 0)
  assert.ok(summary.results.some((result) => result.code === 'operation-tags'))
})

test('formatLintResults renders diagnostics without a document source', () => {
  const formatted = formatLintResults([
    {
      severity: 1,
      code: 'operation-tags',
      message: 'Operation must have non-empty "tags" property.',
      path: ['paths', '/items', 'get'],
      range: {} as never,
    },
  ])

  assert.match(formatted, /\[warn\] operation-tags/)
  assert.match(formatted, /paths\.\/items\.get/)
})

test('summarizeLintResults counts severities', () => {
  const summary = summarizeLintResults([
    { severity: 0, code: 'x', message: 'error', path: [], range: {} as never },
    { severity: 1, code: 'y', message: 'warn', path: [], range: {} as never },
  ])

  assert.equal(summary.errorCount, 1)
  assert.equal(summary.warningCount, 1)
})
