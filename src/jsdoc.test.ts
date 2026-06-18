import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseSync } from 'oxc-parser'
import { test } from 'node:test'
import {
  CommentIndex,
  exceptionToStatusCode,
  parseJSDoc,
  parseJSDocBlock,
  resolveParamDescription,
  summarizeDescription,
} from './jsdoc.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

test('parseJSDoc extracts description and stops prose at tags', () => {
  const value = `*
   * Authenticate a user using the Facebook SSO.
   * If there is no matching member in Vista, create an account.
   * @deprecated use something else
   `

  const parsed = parseJSDoc(value)
  assert.equal(
    parsed.description,
    'Authenticate a user using the Facebook SSO. If there is no matching member in Vista, create an account.',
  )
})

test('parseJSDocBlock returns description only for backward compatibility', () => {
  const value = '* When set, only sessions with showTime strictly after this instant are returned. '
  assert.equal(
    parseJSDocBlock(value),
    'When set, only sessions with showTime strictly after this instant are returned.',
  )
})

test('parseJSDoc parses @param @returns and @throws tags', () => {
  const value = `*
   * Load the home page editorial content.
   * @param ref Prismic preview reference for draft content
   * @param cinemaGroup Cinema group used to localize page content
   * @returns Assembled home page with featured blocks and metadata
   * @throws NotFoundException When the slug does not match any section
   `

  const parsed = parseJSDoc(value)
  assert.equal(parsed.description, 'Load the home page editorial content.')
  assert.equal(parsed.params.ref, 'Prismic preview reference for draft content')
  assert.equal(parsed.params.cinemaGroup, 'Cinema group used to localize page content')
  assert.equal(parsed.returns, 'Assembled home page with featured blocks and metadata')
  assert.deepEqual(parsed.throws, [
    {
      exception: 'NotFoundException',
      description: 'When the slug does not match any section',
    },
  ])
})

test('parseJSDoc simplifies {@link} references', () => {
  const value = '* Same rules as {@link toSessionsByTypeDto}, flattened. '
  assert.equal(parseJSDoc(value).description, 'Same rules as toSessionsByTypeDto, flattened.')
})

test('summarizeDescription uses first sentence when available', () => {
  assert.equal(
    summarizeDescription('Authenticate a user using the Facebook SSO. If there is no matching member in Vista.'),
    'Authenticate a user using the Facebook SSO.',
  )
})

test('resolveParamDescription prefers variable name over HTTP name', () => {
  const jsdoc = parseJSDoc('* @param cinemaGroup Localized cinema group id ')

  assert.equal(
    resolveParamDescription(jsdoc, { name: 'cinema-group', variableName: 'cinemaGroup' }),
    'Localized cinema group id',
  )
})

test('exceptionToStatusCode maps NestJS HTTP exceptions', () => {
  assert.equal(exceptionToStatusCode('NotFoundException'), '404')
  assert.equal(exceptionToStatusCode('BadRequestException'), '400')
})

test('CommentIndex finds leading comments on parsed source', () => {
  const filePath = path.resolve(currentDir, '../../back/src/prismic/dto/prismic-webhook-payload.dto.ts')
  const source = readFileSync(filePath, 'utf8')
  const { program, comments } = parseSync(filePath, source)
  const index = new CommentIndex(comments, source)

  const exportNode = program.body.find((node) => node.declaration?.id?.name === 'PrismicWebhookPayloadDto')
  const classNode = exportNode?.declaration
  const secretProperty = classNode?.body.body.find((member) => member.key?.name === 'secret')

  assert.equal(
    index.getLeadingDescription(classNode?.start),
    'Body shape for POST /prismic/webhook (Prismic CMS).',
  )
  assert.equal(
    index.getLeadingDescription(secretProperty?.start),
    'Present on real webhooks when a secret is configured in Prismic; null on test-trigger.',
  )
})
