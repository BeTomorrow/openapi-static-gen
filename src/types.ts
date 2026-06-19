export type OpenApiSecurityScheme = {
  type: 'http' | 'apiKey' | 'oauth2' | 'openIdConnect'
  scheme?: string
  bearerFormat?: string
  name?: string
  in?: 'query' | 'header' | 'cookie'
  description?: string
}

export type GuardSecurityRule =
  | string
  | { scheme: string; optional?: boolean }
  | { schemes: string[]; optional?: boolean }

export type SecurityRequirement = Record<string, string[]>

export type ParsedJSDoc = {
  description?: string
  params: Record<string, string>
  returns?: string
  throws: Array<{ exception: string; description: string }>
}

export type JsonSchema = {
  type?: string | string[]
  format?: string
  enum?: unknown[]
  items?: JsonSchema
  properties?: Record<string, JsonSchema>
  required?: string[]
  oneOf?: JsonSchema[]
  allOf?: JsonSchema[]
  anyOf?: JsonSchema[]
  $ref?: string
  nullable?: boolean
  additionalProperties?: boolean | JsonSchema
  description?: string
  minLength?: number
  maxLength?: number
  minimum?: number
  maximum?: number
  minItems?: number
  maxItems?: number
  pattern?: string
}

export type OpenApiParameter = {
  name: string
  in: 'query' | 'path' | 'header'
  required?: boolean
  schema: JsonSchema
  description?: string
  variableName?: string
}

export type OpenApiMediaContent = Record<string, { schema: JsonSchema }>

export type OpenApiRequestBody = {
  description?: string
  required?: boolean
  content: OpenApiMediaContent
}

export type OpenApiOperation = {
  summary?: string
  description?: string
  operationId?: string
  tags: string[]
  parameters?: OpenApiParameter[]
  requestBody?: OpenApiRequestBody
  security?: SecurityRequirement[]
  responses: Record<string, { description: string; content?: OpenApiMediaContent }>
}

export type OpenApiDocument = {
  openapi: string
  jsonSchemaDialect?: string
  info: { title: string; version: string }
  paths: Record<string, Partial<Record<'get' | 'post' | 'put' | 'patch' | 'delete', OpenApiOperation>>>
  components: {
    schemas: Record<string, JsonSchema>
    securitySchemes?: Record<string, OpenApiSecurityScheme>
  }
}

export type ControllerRoute = {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete'
  path: string
  operationId: string
  parameters: OpenApiParameter[]
  requestBodyType?: TypeRef
  requestBodyRequired?: boolean
  responseType: TypeRef
  tags: string[]
  controllerFile: string
  version?: string
  description?: string
  jsdoc?: ParsedJSDoc
  requestBodyVariableName?: string
  successStatusCode?: string
  inferredThrows?: import('./infer-errors.js').InferredThrow[]
  guardErrors?: import('./infer-errors.js').InferredGuardError[]
  security?: SecurityRequirement[]
}

export type TypeRef =
  | { kind: 'reference'; name: string; typeArguments?: TypeRef[] }
  | { kind: 'array'; element: TypeRef }
  | { kind: 'union'; members: TypeRef[] }
  | { kind: 'primitive'; type: 'string' | 'number' | 'boolean' }
  | { kind: 'inline'; schema: JsonSchema }
  | { kind: 'void' }
  | { kind: 'null' }

export type ParsedFile = {
  path: string
  program: import('oxc-parser').Program
  comments: Array<{ type: string; value: string; start: number; end: number }>
  source: string
}
