import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseSync } from 'oxc-parser'
import { test } from 'node:test'
import { generateOpenApiFromControllers } from './generate.js'
import {
  buildDocumentSecuritySchemes,
  inferRouteSecurity,
  resolveSecuritySchemes,
} from './infer-security.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(currentDir, '../../back')
const configPath = 'openapi-gen.config.json'

function getControllerMethod(controllerRelativePath: string, methodName: string) {
  const filePath = path.resolve(projectRoot, controllerRelativePath)
  const source = readFileSync(filePath, 'utf8')
  const { program } = parseSync(filePath, source)
  const classNode = program.body.find((node) => node.declaration?.type === 'ClassDeclaration')?.declaration
  const method = classNode?.body.body.find((member) => member.key?.name === methodName)

  return { classNode, method }
}

test('inferRouteSecurity maps BearerGuard to required bearerAuth', () => {
  const { method, classNode } = getControllerMethod('src/users/users.controller.ts', 'getUser')

  assert.deepEqual(inferRouteSecurity(classNode?.decorators, method?.decorators), [{ bearerAuth: [] }])
})

test('inferRouteSecurity maps AnonymousOrBearerGuard to optional bearerAuth', () => {
  const { method, classNode } = getControllerMethod('src/order/order.controller.ts', 'createCinemaOrder')

  assert.deepEqual(inferRouteSecurity(classNode?.decorators, method?.decorators), [
    { bearerAuth: [] },
    {},
  ])
})

test('inferRouteSecurity returns undefined for unguarded routes', () => {
  const { method, classNode } = getControllerMethod('src/users/users.controller.ts', 'createMember')

  assert.equal(inferRouteSecurity(classNode?.decorators, method?.decorators), undefined)
})

test('generateOpenApiFromControllers emits security schemes and per-route security', () => {
  const document = generateOpenApiFromControllers({
    projectRoot,
    outputFile: 'specs/generated/openapi.json',
    configPath,
  })

  assert.deepEqual(document.components.securitySchemes?.bearerAuth, {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
    description: 'JWT access token obtained from the auth endpoints.',
  })

  assert.deepEqual(document.paths['/users/me']?.get?.security, [{ bearerAuth: [] }])
  assert.equal(document.paths['/users']?.post?.security, undefined)
  assert.deepEqual(document.paths['/order/cinema-sessions']?.post?.security, [{ bearerAuth: [] }, {}])

  const routes = [
    { security: document.paths['/users/me']?.get?.security },
    { security: document.paths['/order/cinema-sessions']?.post?.security },
  ]
  assert.deepEqual(buildDocumentSecuritySchemes(routes, resolveSecuritySchemes({})), {
    bearerAuth: document.components.securitySchemes?.bearerAuth,
  })
})
