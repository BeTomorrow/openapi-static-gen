import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseSync } from 'oxc-parser'
import { test } from 'node:test'
import {
  inferGuardErrors,
  inferSuccessStatusCode,
  inferThrownExceptions,
} from './infer-errors.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))

function getMethodBody(controllerRelativePath: string, methodName: string) {
  const filePath = path.resolve(currentDir, '../../back', controllerRelativePath)
  const source = readFileSync(filePath, 'utf8')
  const { program } = parseSync(filePath, source)
  const classNode = program.body.find((node) => node.declaration?.type === 'ClassDeclaration')?.declaration
  const method = classNode?.body.body.find((member) => member.key?.name === methodName)
  return { method, classNode }
}

test('inferThrownExceptions finds explicit throw statements', () => {
  const { method } = getMethodBody('src/editorial/controller/page/home-page.controller.ts', 'getHomePart')
  const throws = inferThrownExceptions(method?.value?.body)

  assert.equal(throws.length, 1)
  assert.equal(throws[0]?.exception, 'NotFoundException')
})

test('inferThrownExceptions finds getOrUnauthorized helper calls', () => {
  const { method } = getMethodBody('src/authentication/authentication.controller.ts', 'authWithEmail')
  const throws = inferThrownExceptions(method?.value?.body)

  assert.equal(throws.length, 1)
  assert.equal(throws[0]?.exception, 'UnauthorizedException')
})

test('inferSuccessStatusCode reads @HttpCode(HttpStatus.CREATED)', () => {
  const { method } = getMethodBody('src/order/order.controller.ts', 'createCinemaOrder')
  assert.equal(inferSuccessStatusCode(method?.decorators), '201')
})

test('inferGuardErrors maps auth guards to 401', () => {
  const { method, classNode } = getMethodBody(
    'src/users/newsletter/users-newsletter.controller.ts',
    'subscribeMemberToNewsletter',
  )
  const errors = [...inferGuardErrors(classNode?.decorators), ...inferGuardErrors(method?.decorators)]

  assert.ok(errors.some((error) => error.statusCode === '401'))
})
