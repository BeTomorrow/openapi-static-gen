import assert from 'node:assert/strict'
import { test } from 'node:test'
import { extractControllerRoutes } from './extract-controller.js'
import { clearParseCache } from './parse-file.js'
import { fixtureRoot, fixtureSrcPath } from '../test/helpers/fixtures.js'

const controllerPath = fixtureSrcPath('editorial/controller/page/home-page.controller.ts')
const authControllerPath = fixtureSrcPath('authentication/authentication.controller.ts')

test('extractControllerRoutes returns three home-page routes', () => {
  clearParseCache()
  const routes = extractControllerRoutes(controllerPath, {
    projectRoot: fixtureRoot,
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
    projectRoot: fixtureRoot,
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
    projectRoot: fixtureRoot,
  })

  const byPath = Object.fromEntries(routes.map((route) => [route.path, route.responseType]))

  assert.deepEqual(byPath['/home-page'], { kind: 'reference', name: 'HomePageDto' })
  assert.deepEqual(byPath['/home-page/slugs'], { kind: 'array', element: { kind: 'primitive', type: 'string' } })
  assert.deepEqual(byPath['/home-page/{slug}'], { kind: 'reference', name: 'ContentDto' })
})

test('extractControllerRoutes captures @Body request types', () => {
  clearParseCache()
  const routes = extractControllerRoutes(authControllerPath, {
    projectRoot: fixtureRoot,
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
    projectRoot: fixtureRoot,
  })

  const facebookRoute = routes.find((route) => route.path === '/auth/facebook')
  assert.ok(facebookRoute?.description)
  assert.match(facebookRoute.description, /external OAuth provider/)
  assert.match(facebookRoute.description, /create one/)
})

test('extractControllerRoutes captures @param and @returns from JSDoc', () => {
  clearParseCache()
  const routes = extractControllerRoutes(controllerPath, {
    projectRoot: fixtureRoot,
  })

  const homeRoute = routes.find((route) => route.path === '/home-page')
  assert.ok(homeRoute?.jsdoc)
  assert.equal(homeRoute.jsdoc.params.ref, 'Preview reference for draft content')
  assert.equal(homeRoute.jsdoc.params.cinemaGroup, 'Locale group used to localize page content')
  assert.equal(homeRoute.jsdoc.returns, 'Assembled home page with featured blocks and metadata')

  const slugRoute = routes.find((route) => route.path === '/home-page/{slug}')
  assert.ok(slugRoute?.jsdoc)
  assert.equal(slugRoute.jsdoc.throws[0]?.exception, 'NotFoundException')
})

test('extractControllerRoutes includes all exported controller classes in one file', () => {
  clearParseCache()
  const orderControllerPath = fixtureSrcPath('order/order.controller.ts')
  const routes = extractControllerRoutes(orderControllerPath, {
    projectRoot: fixtureRoot,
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
