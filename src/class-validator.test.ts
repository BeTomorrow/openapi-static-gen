import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { generateOpenApiFromControllers } from './generate.js'
import { SchemaRegistry } from './schema-registry.js'

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(currentDir, '../../back')
const configPath = 'openapi-gen.config.json'

test('SchemaRegistry applies class-validator formats and required rules', () => {
  const registry = new SchemaRegistry(projectRoot)

  registry.resolveEntryTypes([
    {
      name: 'ContactDto',
      fromFile: path.join(projectRoot, 'src/contact/dto/contact.dto.ts'),
    },
    {
      name: 'CreateMemberPayloadDto',
      fromFile: path.join(projectRoot, 'src/users/dto/create-member-payload.dto.ts'),
    },
    {
      name: 'SearchParamsDto',
      fromFile: path.join(projectRoot, 'src/search/dto/search-params.dto.ts'),
    },
  ])

  const contact = registry.getSchemas().ContactDto
  assert.equal(contact?.properties?.email?.format, 'email')
  assert.deepEqual(contact?.required, ['lastName', 'firstName', 'email', 'message'])
  assert.equal(contact?.required?.includes('phoneNumber'), false)

  const member = registry.getSchemas().CreateMemberPayloadDto
  assert.equal(member?.properties?.email?.format, 'email')
  assert.equal(member?.properties?.birthDate?.format, 'date')
  assert.equal(member?.required?.includes('birthDate'), false)
  assert.equal(member?.required?.includes('gender'), false)

  assert.equal(registry.getSchemas().SearchParamsDto?.properties?.term?.minLength, 2)
})

test('SchemaRegistry applies numeric bounds and enum constraints', () => {
  const registry = new SchemaRegistry(projectRoot)

  registry.resolveEntryTypes([
    {
      name: 'EditOrderSessionDto',
      fromFile: path.join(projectRoot, 'src/order/dto/edit-order.dto.ts'),
    },
    {
      name: 'AddUserThirdPartyCardDto',
      fromFile: path.join(projectRoot, 'src/third-party-card/dto/add-user-third-party-card.dto.ts'),
    },
    {
      name: 'PaymentIntentDto',
      fromFile: path.join(projectRoot, 'src/stripe/dto/payment-intent.dto.ts'),
    },
  ])

  assert.equal(registry.getSchemas().EditOrderSessionDto?.properties?.nbUGCTickets?.maximum, 10)
  assert.equal(registry.getSchemas().AddUserThirdPartyCardDto?.properties?.cardNumber?.maxLength, 50)
  assert.equal(
    registry.getSchemas().PaymentIntentDto?.properties?.status?.$ref,
    '#/components/schemas/PaymentIntentStatus',
  )
  assert.deepEqual(registry.getSchemas().PaymentIntentStatus?.enum, [
    'requires_payment_method',
    'requires_confirmation',
    'requires_action',
    'processing',
    'requires_capture',
    'canceled',
    'succeeded',
  ])
})

test('SchemaRegistry omits @Exclude properties from DTO schemas', () => {
  const registry = new SchemaRegistry(projectRoot)

  registry.resolveEntryTypes([
    {
      name: 'NewCinemaOrderDto',
      fromFile: path.join(projectRoot, 'src/order/dto/new-order.dto.ts'),
    },
  ])

  const ownPart = registry.getSchemas().NewCinemaOrderDto?.allOf?.find(
    (part) => part.properties?.cinemaId,
  )
  assert.equal(ownPart?.properties?.type, undefined)
  assert.equal(ownPart?.properties?.subType, undefined)
  assert.ok(ownPart?.properties?.cinemaId)
})

test('generateOpenApiFromControllers includes validator constraints in openapi.json', () => {
  const document = generateOpenApiFromControllers({
    projectRoot,
    outputFile: 'specs/generated/openapi.json',
    configPath,
  })

  assert.equal(document.components.schemas.ContactDto?.properties?.email?.format, 'email')
  assert.equal(document.components.schemas.EditOrderSessionDto?.properties?.nbUGCTickets?.maximum, 10)
})
