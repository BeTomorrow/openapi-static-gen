import assert from 'node:assert/strict'
import { test } from 'node:test'
import { discoverControllerFiles } from './discover-controllers.js'
import { generateOpenApiFromController, generateOpenApiFromControllers } from './generate.js'
import { fixtureConfigPath, fixtureRelativeSrc, fixtureRoot } from '../test/helpers/fixtures.js'

const controllerFile = fixtureRelativeSrc('editorial/controller/page/home-page.controller.ts')

test('generateOpenApiFromController builds HomePageDto schema with required fields', () => {
  const document = generateOpenApiFromController({
    projectRoot: fixtureRoot,
    controllerFile,
    outputFile: 'specs/generated/home-page.openapi.json',
    configPath: fixtureConfigPath,
    title: 'Home page API',
  })

  const homePageSchema = document.components.schemas.HomePageDto
  assert.ok(homePageSchema)
  assert.deepEqual(homePageSchema.required, ['featured', 'content', 'metaData'])
  assert.equal(homePageSchema.properties?.featured?.type, 'array')
  assert.equal(homePageSchema.properties?.content?.type, 'array')
  assert.equal(homePageSchema.properties?.metaData?.$ref, '#/components/schemas/SeoMetaData')
})

test('generateOpenApiFromController models ContentDto as oneOf discriminated variants', () => {
  const document = generateOpenApiFromController({
    projectRoot: fixtureRoot,
    controllerFile,
    outputFile: 'specs/generated/home-page.openapi.json',
    configPath: fixtureConfigPath,
    title: 'Home page API',
  })

  const contentSchema = document.components.schemas.ContentDto
  assert.ok(contentSchema?.oneOf)
  assert.equal(contentSchema.oneOf.length, 8)

  const filmList = document.components.schemas.FilmListDto
  assert.ok(filmList)
  assert.equal(filmList.properties?.type?.enum?.[0], 'film-list')
  assert.ok(filmList.required?.includes('type'))
})

test('generateOpenApiFromController includes editorial paths', () => {
  const document = generateOpenApiFromController({
    projectRoot: fixtureRoot,
    controllerFile,
    outputFile: 'specs/generated/home-page.openapi.json',
    configPath: fixtureConfigPath,
    title: 'Home page API',
  })

  assert.ok(document.paths['/home-page']?.get)
  assert.ok(document.paths['/home-page/slugs']?.get)
  assert.ok(document.paths['/home-page/{slug}']?.get)
  assert.deepEqual(document.paths['/home-page']?.get?.tags, ['editorial'])
})

test('discoverControllerFiles finds all sample API controllers', () => {
  const controllers = discoverControllerFiles(fixtureRoot + '/src')
  assert.ok(controllers.length >= 10)
  assert.ok(controllers.some((file) => file.endsWith('home-page.controller.ts')))
})

test('generateOpenApiFromControllers merges every controller', () => {
  const document = generateOpenApiFromControllers({
    projectRoot: fixtureRoot,
    outputFile: 'specs/generated/openapi.json',
    configPath: fixtureConfigPath,
  })

  assert.equal(document.info.title, 'Sample API — generated')
  assert.ok(document.paths['/home-page']?.get)
  assert.ok(document.paths['/health']?.get)
  assert.ok(document.paths['/order/cinema-sessions']?.post)
  assert.ok(Object.keys(document.paths).length >= 15)
  assert.ok(Object.keys(document.components.schemas).length >= 20)
})

test('generateOpenApiFromControllers includes request bodies for POST routes', () => {
  const document = generateOpenApiFromControllers({
    projectRoot: fixtureRoot,
    outputFile: 'specs/generated/openapi.json',
    configPath: fixtureConfigPath,
  })

  const authEmail = document.paths['/auth/email']?.post
  assert.ok(authEmail?.requestBody)
  assert.equal(authEmail.requestBody.required, true)
  assert.equal(
    authEmail.requestBody.content['application/json'].schema.$ref,
    '#/components/schemas/EmailAuthenticationRequestDto',
  )

  const emailSchema = document.components.schemas.EmailAuthenticationRequestDto
  assert.ok(emailSchema)
  assert.deepEqual(emailSchema.required, ['email', 'password'])
})

test('generateOpenApiFromControllers includes JSDoc descriptions on operations and schemas', () => {
  const document = generateOpenApiFromControllers({
    projectRoot: fixtureRoot,
    outputFile: 'specs/generated/openapi.json',
    configPath: fixtureConfigPath,
  })

  const facebookAuth = document.paths['/auth/facebook']?.post
  assert.ok(facebookAuth)
  assert.equal(facebookAuth.summary, 'Authenticate a user using an external OAuth provider.')
  assert.match(facebookAuth.description ?? '', /create one/)

  const webhookSchema = document.components.schemas.WebhookPayloadDto
  assert.equal(webhookSchema?.description, 'Body shape for POST /cms/webhook.')
  assert.equal(
    webhookSchema?.properties?.secret?.description,
    'Present on signed webhooks; null on test-trigger payloads.',
  )
})

test('generateOpenApiFromControllers applies @param @returns and @throws tags', () => {
  const document = generateOpenApiFromControllers({
    projectRoot: fixtureRoot,
    outputFile: 'specs/generated/openapi.json',
    configPath: fixtureConfigPath,
  })

  const homePage = document.paths['/home-page']?.get
  assert.ok(homePage)
  assert.equal(homePage.responses['200']?.description, 'Assembled home page with featured blocks and metadata')
  assert.equal(
    homePage.parameters?.find((parameter) => parameter.name === 'ref')?.description,
    'Preview reference for draft content',
  )
  assert.equal(
    homePage.parameters?.find((parameter) => parameter.name === 'cinema-group')?.description,
    'Locale group used to localize page content',
  )

  const homePart = document.paths['/home-page/{slug}']?.get
  assert.ok(homePart)
  assert.equal(homePart.responses['404']?.description, 'When the slug does not match any section')

  const refresh = document.paths['/auth/refresh']?.post
  assert.ok(refresh)
  assert.equal(refresh.responses['200']?.description, 'New access and refresh tokens')
  assert.equal(refresh.requestBody?.description, 'Refresh token payload')
})

test('generateOpenApiFromControllers infers non-200 responses from code and decorators', () => {
  const document = generateOpenApiFromControllers({
    projectRoot: fixtureRoot,
    outputFile: 'specs/generated/openapi.json',
    configPath: fixtureConfigPath,
  })

  const authEmail = document.paths['/auth/email']?.post
  assert.ok(authEmail?.responses['401'])

  const createOrder = document.paths['/order/cinema-sessions']?.post
  assert.ok(createOrder?.responses['201'])
  assert.ok(createOrder?.responses['401'])
  assert.ok(createOrder?.responses['429'])

  const usersMe = document.paths['/users/me']?.get
  assert.ok(usersMe?.responses['401'])
})

test('generateOpenApiFromControllers resolves TypeScript enums and as const unions', () => {
  const document = generateOpenApiFromControllers({
    projectRoot: fixtureRoot,
    outputFile: 'specs/generated/openapi.json',
    configPath: fixtureConfigPath,
  })

  assert.deepEqual(document.components.schemas.OrderType, {
    type: 'string',
    enum: ['CINEMA_SESSIONS', 'TOKEN_CARD', 'SEASON_PASS', 'UGC'],
  })

  const orderDto = document.components.schemas.OrderDto
  assert.equal(orderDto?.properties?.type?.$ref, '#/components/schemas/OrderType')

  assert.equal(
    document.components.schemas.CreateMemberPayloadDto?.properties?.gender?.$ref,
    '#/components/schemas/Gender',
  )
  assert.deepEqual(document.components.schemas.Gender, {
    type: 'string',
    enum: ['Male', 'Female', 'Unknown', ''],
  })
})
