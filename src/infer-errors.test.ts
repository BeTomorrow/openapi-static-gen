import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseSync } from 'oxc-parser'
import {
  inferGuardErrors,
  inferSuccessStatusCode,
  inferThrownExceptions,
} from './infer-errors.js'
import { fixtureSrcPath } from '../test/helpers/fixtures.js'

function getMethodBody(controllerRelativePath: string, methodName: string) {
  const filePath = fixtureSrcPath(controllerRelativePath)
  const source = readFileSync(filePath, 'utf8')
  const { program } = parseSync(filePath, source)
  const classNode = program.body.find((node) => node.declaration?.type === 'ClassDeclaration')?.declaration
  const method = classNode?.body.body.find((member) => member.key?.name === methodName)
  return { method, classNode }
}

test('inferThrownExceptions finds explicit throw statements', () => {
  const { method } = getMethodBody('editorial/controller/page/home-page.controller.ts', 'getHomePart')
  const throws = inferThrownExceptions(method?.value?.body)

  assert.equal(throws.length, 1)
  assert.equal(throws[0]?.exception, 'NotFoundException')
})

test('inferThrownExceptions finds getOrUnauthorized helper calls', () => {
  const { method } = getMethodBody('authentication/authentication.controller.ts', 'authWithEmail')
  const throws = inferThrownExceptions(method?.value?.body)

  assert.equal(throws.length, 1)
  assert.equal(throws[0]?.exception, 'UnauthorizedException')
})

test('inferSuccessStatusCode reads @HttpCode(HttpStatus.CREATED)', () => {
  const { method } = getMethodBody('order/order.controller.ts', 'createCinemaOrder')
  assert.equal(inferSuccessStatusCode(method?.decorators), '201')
})

test('inferGuardErrors maps auth guards to 401', () => {
  const { method, classNode } = getMethodBody(
    'users/newsletter/users-newsletter.controller.ts',
    'subscribeMemberToNewsletter',
  )
  const errors = [...inferGuardErrors(classNode?.decorators), ...inferGuardErrors(method?.decorators)]

  assert.ok(errors.some((error) => error.statusCode === '401'))
})
