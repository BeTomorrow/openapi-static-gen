import type { AstNode } from './ast.js'
import { getDecoratorName, getIdentifierName, walkAst } from './ast.js'

export type InferredThrow = {
  exception: string
  message?: string
}

export type InferredGuardError = {
  statusCode: string
  description: string
}

const HTTP_STATUS_MEMBER: Record<string, string> = {
  CONTINUE: '100',
  SWITCHING_PROTOCOLS: '101',
  OK: '200',
  CREATED: '201',
  ACCEPTED: '202',
  NO_CONTENT: '204',
  RESET_CONTENT: '205',
  PARTIAL_CONTENT: '206',
  AMBIGUOUS: '300',
  MOVED_PERMANENTLY: '301',
  FOUND: '302',
  SEE_OTHER: '303',
  NOT_MODIFIED: '304',
  TEMPORARY_REDIRECT: '307',
  PERMANENT_REDIRECT: '308',
  BAD_REQUEST: '400',
  UNAUTHORIZED: '401',
  PAYMENT_REQUIRED: '402',
  FORBIDDEN: '403',
  NOT_FOUND: '404',
  METHOD_NOT_ALLOWED: '405',
  NOT_ACCEPTABLE: '406',
  PROXY_AUTHENTICATION_REQUIRED: '407',
  REQUEST_TIMEOUT: '408',
  CONFLICT: '409',
  GONE: '410',
  LENGTH_REQUIRED: '411',
  PRECONDITION_FAILED: '412',
  PAYLOAD_TOO_LARGE: '413',
  URI_TOO_LONG: '414',
  UNSUPPORTED_MEDIA_TYPE: '415',
  REQUESTED_RANGE_NOT_SATISFIABLE: '416',
  EXPECTATION_FAILED: '417',
  I_AM_A_TEAPOT: '418',
  MISDIRECTED: '421',
  UNPROCESSABLE_ENTITY: '422',
  FAILED_DEPENDENCY: '424',
  PRECONDITION_REQUIRED: '428',
  TOO_MANY_REQUESTS: '429',
  INTERNAL_SERVER_ERROR: '500',
  NOT_IMPLEMENTED: '501',
  BAD_GATEWAY: '502',
  SERVICE_UNAVAILABLE: '503',
  GATEWAY_TIMEOUT: '504',
  HTTP_VERSION_NOT_SUPPORTED: '505',
}

const GUARD_STATUS_CODES: Record<string, string> = {
  BearerGuard: '401',
  AnonymousOrBearerGuard: '401',
  ThrottlerGuard: '429',
  ThrottlerProxyGuard: '429',
  RateLimitGuard: '429',
}

const STATUS_DESCRIPTIONS: Record<string, string> = {
  '400': 'Bad Request',
  '401': 'Unauthorized',
  '403': 'Forbidden',
  '404': 'Not Found',
  '409': 'Conflict',
  '410': 'Gone',
  '413': 'Payload Too Large',
  '415': 'Unsupported Media Type',
  '422': 'Unprocessable Entity',
  '429': 'Too Many Requests',
  '500': 'Internal Server Error',
  '501': 'Not Implemented',
  '502': 'Bad Gateway',
  '503': 'Service Unavailable',
  '504': 'Gateway Timeout',
}

const HELPER_EXCEPTIONS: Record<string, string> = {
  getOrUnauthorized: 'UnauthorizedException',
  getOrBadRequest: 'BadRequestException',
}

function getStringLiteral(node: AstNode | null | undefined): string | undefined {
  if (node?.type === 'Literal' && typeof node.value === 'string') {
    return node.value
  }

  return undefined
}

function parseHttpStatusArg(arg: AstNode | undefined): string | undefined {
  if (!arg) {
    return undefined
  }

  if (arg.type === 'Literal' && typeof arg.value === 'number') {
    return String(arg.value)
  }

  if (arg.type === 'MemberExpression' && getIdentifierName(arg.object) === 'HttpStatus') {
    const member = getIdentifierName(arg.property)
    return member ? HTTP_STATUS_MEMBER[member] : undefined
  }

  return undefined
}

export function collectGuardNames(decorators: AstNode[] | undefined): string[] {
  const guards: string[] = []

  for (const decorator of decorators ?? []) {
    if (getDecoratorName(decorator) !== 'UseGuards') {
      continue
    }

    const expression = decorator.expression
    if (expression?.type !== 'CallExpression') {
      continue
    }

    for (const arg of expression.arguments ?? []) {
      const guardName = getIdentifierName(arg)
      if (guardName) {
        guards.push(guardName)
      }
    }
  }

  return guards
}

export function inferSuccessStatusCode(decorators: AstNode[] | undefined): string {
  for (const decorator of decorators ?? []) {
    if (getDecoratorName(decorator) !== 'HttpCode') {
      continue
    }

    const expression = decorator.expression
    if (expression?.type !== 'CallExpression') {
      continue
    }

    const statusCode = parseHttpStatusArg(expression.arguments?.[0])
    if (statusCode) {
      return statusCode
    }
  }

  return '200'
}

export function inferThrownExceptions(methodBody: AstNode | null | undefined): InferredThrow[] {
  const throws: InferredThrow[] = []
  const seen = new Set<string>()

  const add = (exception: string, message?: string) => {
    if (seen.has(exception)) {
      return
    }

    seen.add(exception)
    throws.push({ exception, message })
  }

  walkAst(methodBody, (node) => {
    if (node.type === 'ThrowStatement' && node.argument?.type === 'NewExpression') {
      const exception = getIdentifierName(node.argument.callee)
      if (exception) {
        add(exception, getStringLiteral(node.argument.arguments?.[0]))
      }
      return
    }

    if (node.type === 'CallExpression') {
      const calleeName = getIdentifierName(node.callee)
      if (!calleeName) {
        return
      }

      const helperException = HELPER_EXCEPTIONS[calleeName]
      if (helperException) {
        add(helperException)
      }
    }
  })

  return throws
}

export function inferGuardErrors(
  decorators: AstNode[] | undefined,
  guardStatusCodes: Record<string, string> = GUARD_STATUS_CODES,
): InferredGuardError[] {
  const errors: InferredGuardError[] = []
  const seen = new Set<string>()

  for (const guardName of collectGuardNames(decorators)) {
    const statusCode = guardStatusCodes[guardName]
    if (!statusCode || seen.has(statusCode)) {
      continue
    }

    seen.add(statusCode)
    errors.push({
      statusCode,
      description: defaultStatusDescription(statusCode),
    })
  }

  return errors
}

export function defaultStatusDescription(statusCode: string): string {
  return STATUS_DESCRIPTIONS[statusCode] ?? `HTTP ${statusCode}`
}

export { GUARD_STATUS_CODES }
