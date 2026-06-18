import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  duplicateRouteSkipReason,
  formatSkippedDuplicateRoute,
  shouldPreferRoute,
} from './duplicate-routes.js'
import type { ControllerRoute } from './types.js'

function route(overrides: Partial<ControllerRoute> & Pick<ControllerRoute, 'operationId'>): ControllerRoute {
  return {
    controllerFile: '/project/src/order/order.controller.ts',
    method: 'post',
    path: '/order/cinema-sessions',
    operationId: overrides.operationId,
    tags: ['order'],
    parameters: [],
    responseType: { kind: 'void' },
    ...overrides,
  }
}

test('shouldPreferRoute prefers configured API version', () => {
  const versioned = route({ operationId: 'OrderController_createCinemaOrder', version: '3.0' })
  const legacy = route({ operationId: 'OrderController_legacyCreateCinemaOrder' })

  assert.equal(shouldPreferRoute(versioned, legacy, '3.0'), true)
  assert.equal(shouldPreferRoute(legacy, versioned, '3.0'), false)
})

test('duplicateRouteSkipReason explains preferredApiVersion', () => {
  const versioned = route({ operationId: 'OrderController_createCinemaOrder', version: '3.0' })
  const legacy = route({ operationId: 'OrderController_legacyCreateCinemaOrder' })

  assert.match(
    duplicateRouteSkipReason(legacy, versioned, '3.0'),
    /preferredApiVersion "3.0"/,
  )
})

test('formatSkippedDuplicateRoute includes method, path, handler, and reason', () => {
  const versioned = route({ operationId: 'OrderController_createCinemaOrder', version: '3.0' })
  const legacy = route({ operationId: 'OrderController_legacyCreateCinemaOrder' })

  const line = formatSkippedDuplicateRoute(legacy, versioned, '3.0')

  assert.match(line, /^POST \/order\/cinema-sessions \(OrderController_legacyCreateCinemaOrder\):/)
  assert.match(line, /duplicate path\/method/)
  assert.match(line, /preferredApiVersion "3.0"/)
})
