import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseSync } from 'oxc-parser'
import {
  CommentIndex,
  exceptionToStatusCode,
  parseJSDoc,
  parseJSDocBlock,
  resolveParamDescription,
  summarizeDescription,
} from './jsdoc.js'
import { fixtureSrcPath } from '../test/helpers/fixtures.js'

test('parseJSDoc extracts description and stops prose at tags', () => {
  const value = `*
   * Authenticate a user using an external OAuth provider.
   * If there is no matching account, create one.
   * @deprecated use something else
   `

  const parsed = parseJSDoc(value)
  assert.equal(
    parsed.description,
    'Authenticate a user using an external OAuth provider. If there is no matching account, create one.',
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
   * Load the home page content.
   * @param ref Preview reference for draft content
   * @param cinemaGroup Locale group used to localize page content
   * @returns Assembled home page with featured blocks and metadata
   * @throws NotFoundException When the slug does not match any section
   `

  const parsed = parseJSDoc(value)
  assert.equal(parsed.description, 'Load the home page content.')
  assert.equal(parsed.params.ref, 'Preview reference for draft content')
  assert.equal(parsed.params.cinemaGroup, 'Locale group used to localize page content')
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
    summarizeDescription('Authenticate a user using an external OAuth provider. If there is no matching account.'),
    'Authenticate a user using an external OAuth provider.',
  )
})

test('resolveParamDescription prefers variable name over HTTP name', () => {
  const jsdoc = parseJSDoc('* @param cinemaGroup Localized locale group id ')

  assert.equal(
    resolveParamDescription(jsdoc, { name: 'cinema-group', variableName: 'cinemaGroup' }),
    'Localized locale group id',
  )
})

test('exceptionToStatusCode maps NestJS HTTP exceptions', () => {
  assert.equal(exceptionToStatusCode('NotFoundException'), '404')
  assert.equal(exceptionToStatusCode('BadRequestException'), '400')
})

test('CommentIndex finds leading comments on parsed source', () => {
  const filePath = fixtureSrcPath('cms/dto/webhook-payload.dto.ts')
  const source = readFileSync(filePath, 'utf8')
  const { program, comments } = parseSync(filePath, source)
  const index = new CommentIndex(comments, source)

  const exportNode = program.body.find((node) => node.declaration?.id?.name === 'WebhookPayloadDto')
  const classNode = exportNode?.declaration
  const secretProperty = classNode?.body.body.find((member) => member.key?.name === 'secret')

  assert.equal(
    index.getLeadingDescription(classNode?.start),
    'Body shape for POST /cms/webhook.',
  )
  assert.equal(
    index.getLeadingDescription(secretProperty?.start),
    'Present on signed webhooks; null on test-trigger payloads.',
  )
})
