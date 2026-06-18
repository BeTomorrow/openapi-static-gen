import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { clearParseCache } from './parse-file.js'
import { extractControllerRoutes } from './extract-controller.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const controllerPath = path.resolve(
  currentDir,
  '../../back/src/editorial/controller/page/home-page.controller.ts',
)
const authControllerPath = path.resolve(
  currentDir,
  '../../back/src/authentication/authentication.controller.ts',
)

test('extractControllerRoutes returns three home-page routes', () => {
  clearParseCache()
  const routes = extractControllerRoutes(controllerPath, {
    projectRoot: path.resolve(currentDir, '../../back'),
  })

  assert.equal(routes.length, 3)
  assert.deepEqual(
    routes.map((route) => ({ method: route.method, path: route.path })),
    [
      { method: 'get', path: '/home-page' },
      { method: 'get', path: '/home-page/slugs' },
      { method: 'get', path: '/home-page/{slug}' },
    ],
  )
})

test('extractControllerRoutes captures query and path parameters', () => {
  clearParseCache()
  const routes = extractControllerRoutes(controllerPath, {
    projectRoot: path.resolve(currentDir, '../../back'),
  })
  const homeRoute = routes.find((route) => route.path === '/home-page')
  const slugRoute = routes.find((route) => route.path === '/home-page/{slug}')

  assert.ok(homeRoute)
  assert.deepEqual(
    homeRoute.parameters.map((parameter) => parameter.name),
    ['ref', 'cinema-group'],
  )

  assert.ok(slugRoute)
  assert.deepEqual(
    slugRoute.parameters.map((parameter) => ({ name: parameter.name, in: parameter.in, required: parameter.required })),
    [
      { name: 'slug', in: 'path', required: true },
      { name: 'ref', in: 'query', required: false },
      { name: 'cinema-group', in: 'query', required: false },
    ],
  )
})

test('extractControllerRoutes resolves Promise return types', () => {
  clearParseCache()
  const routes = extractControllerRoutes(controllerPath, {
    projectRoot: path.resolve(currentDir, '../../back'),
  })

  const byPath = Object.fromEntries(routes.map((route) => [route.path, route.responseType]))

  assert.deepEqual(byPath['/home-page'], { kind: 'reference', name: 'HomePageDto' })
  assert.deepEqual(byPath['/home-page/slugs'], { kind: 'array', element: { kind: 'primitive', type: 'string' } })
  assert.deepEqual(byPath['/home-page/{slug}'], { kind: 'reference', name: 'ContentDto' })
})

test('extractControllerRoutes captures @Body request types', () => {
  clearParseCache()
  const routes = extractControllerRoutes(authControllerPath, {
    projectRoot: path.resolve(currentDir, '../../back'),
  })

  const emailRoute = routes.find((route) => route.path === '/auth/email')
  const refreshRoute = routes.find((route) => route.path === '/auth/refresh')

  assert.ok(emailRoute)
  assert.deepEqual(emailRoute.requestBodyType, { kind: 'reference', name: 'EmailAuthenticationRequestDto' })
  assert.equal(emailRoute.requestBodyRequired, true)

  assert.ok(refreshRoute)
  assert.deepEqual(refreshRoute.requestBodyType, { kind: 'reference', name: 'TokensRefreshBodyDto' })
})

test('extractControllerRoutes captures method JSDoc descriptions', () => {
  clearParseCache()
  const routes = extractControllerRoutes(authControllerPath, {
    projectRoot: path.resolve(currentDir, '../../back'),
  })

  const facebookRoute = routes.find((route) => route.path === '/auth/facebook')
  assert.ok(facebookRoute?.description)
  assert.match(facebookRoute.description, /Facebook SSO/)
  assert.match(facebookRoute.description, /create an account/)
})

test('extractControllerRoutes captures @param and @returns from JSDoc', () => {
  clearParseCache()
  const routes = extractControllerRoutes(controllerPath, {
    projectRoot: path.resolve(currentDir, '../../back'),
  })

  const homeRoute = routes.find((route) => route.path === '/home-page')
  assert.ok(homeRoute?.jsdoc)
  assert.equal(homeRoute.jsdoc.params.ref, 'Prismic preview reference for draft content')
  assert.equal(homeRoute.jsdoc.params.cinemaGroup, 'Cinema group used to localize page content')
  assert.equal(homeRoute.jsdoc.returns, 'Assembled home page with featured blocks and metadata')

  const slugRoute = routes.find((route) => route.path === '/home-page/{slug}')
  assert.ok(slugRoute?.jsdoc)
  assert.equal(slugRoute.jsdoc.throws[0]?.exception, 'NotFoundException')
})

test('extractControllerRoutes includes all exported controller classes in one file', () => {
  clearParseCache()
  const orderControllerPath = path.resolve(currentDir, '../../back/src/order/order.controller.ts')
  const routes = extractControllerRoutes(orderControllerPath, {
    projectRoot: path.resolve(currentDir, '../../back'),
  })

  const paths = routes.map((route) => ({ method: route.method, path: route.path }))
  assert.ok(paths.some((route) => route.path === '/bookings/me/past' && route.method === 'get'))
  assert.ok(paths.some((route) => route.path === '/bookings/me/upcoming' && route.method === 'get'))
  assert.ok(
    paths.some(
      (route) => route.path === '/bookings/me/{bookingId}/cancel' && route.method === 'delete',
    ),
  )
  assert.ok(
    paths.some((route) => route.path === '/bookings/me/additional-tickets' && route.method === 'get'),
  )
})
