import type { ParsedFile, ParsedJSDoc } from './types.js'

export type { ParsedJSDoc }

type BlockComment = {
  start: number
  end: number
  value: string
}

const NEST_HTTP_EXCEPTION_STATUS: Record<string, string> = {
  BadRequestException: '400',
  UnauthorizedException: '401',
  ForbiddenException: '403',
  NotFoundException: '404',
  ConflictException: '409',
  GoneException: '410',
  PayloadTooLargeException: '413',
  UnsupportedMediaTypeException: '415',
  UnprocessableEntityException: '422',
  TooManyRequestsException: '429',
  InternalServerErrorException: '500',
  NotImplementedException: '501',
  BadGatewayException: '502',
  ServiceUnavailableException: '503',
  GatewayTimeoutException: '504',
}

export function isLeadingCommentGap(source: string, from: number, to: number): boolean {
  return /^\s*(?:export\s+)?(?:default\s+)?$/.test(source.slice(from, to))
}

function normalizeDescription(text: string): string {
  return text
    .replace(/\{@link\s+([^}|]+)(?:\s*\|[^}]*)?\}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

export function parseJSDoc(value: string): ParsedJSDoc {
  const lines = value.split('\n').map((line) => line.replace(/^\s*\*\s?/, '').trimEnd())
  const result: ParsedJSDoc = { params: {}, throws: [] }
  const descriptionLines: string[] = []
  let index = 0

  for (; index < lines.length; index += 1) {
    const trimmed = lines[index].trim()
    if (trimmed.startsWith('@')) {
      break
    }

    if (trimmed === '' && descriptionLines.length === 0) {
      continue
    }

    descriptionLines.push(trimmed)
  }

  if (descriptionLines.length > 0) {
    result.description = normalizeDescription(descriptionLines.join(' '))
  }

  for (; index < lines.length; index += 1) {
    const trimmed = lines[index].trim()
    if (!trimmed.startsWith('@')) {
      continue
    }

    const paramMatch = trimmed.match(/^@param\s+(?:\{[^}]+\}\s+)?(\w+)\s+(.*)$/)
    if (paramMatch) {
      result.params[paramMatch[1]] = normalizeDescription(paramMatch[2])
      continue
    }

    const returnsMatch = trimmed.match(/^@returns?\s+(.*)$/)
    if (returnsMatch) {
      result.returns = normalizeDescription(returnsMatch[1])
      continue
    }

    const throwsMatch = trimmed.match(/^@throws\s+(?:\{([^}]+)\}\s*(.*)|(\w+)(?:\s+(.*))?)$/)
    if (throwsMatch) {
      const exception = throwsMatch[1] ?? throwsMatch[3] ?? 'Error'
      const description = normalizeDescription(throwsMatch[2] ?? throwsMatch[4] ?? exception)
      result.throws.push({ exception, description })
    }
  }

  return result
}

/** @deprecated Use parseJSDoc(value).description */
export function parseJSDocBlock(value: string): string {
  return parseJSDoc(value).description ?? ''
}

export function summarizeDescription(description: string): string {
  const period = description.indexOf('.')
  if (period > 0 && period < 120) {
    return description.slice(0, period + 1)
  }

  return description.length > 80 ? `${description.slice(0, 77)}...` : description
}

export function exceptionToStatusCode(exceptionName: string): string | undefined {
  const normalized = exceptionName.replace(/^new\s+/, '').replace(/\(.*/, '').trim()
  return NEST_HTTP_EXCEPTION_STATUS[normalized]
}

export function resolveParamDescription(
  jsdoc: ParsedJSDoc | undefined,
  parameter: { name: string; variableName?: string },
): string | undefined {
  if (!jsdoc) {
    return undefined
  }

  if (parameter.variableName && jsdoc.params[parameter.variableName]) {
    return jsdoc.params[parameter.variableName]
  }

  return jsdoc.params[parameter.name]
}

export class CommentIndex {
  private readonly blockComments: BlockComment[]

  constructor(
    comments: Array<{ type: string; value: string; start: number; end: number }>,
    private readonly source: string,
  ) {
    this.blockComments = comments
      .filter((comment) => comment.type === 'Block')
      .sort((left, right) => left.start - right.start)
  }

  getLeadingJSDoc(nodeStart: number | undefined): ParsedJSDoc | undefined {
    const comment = this.findLeadingComment(nodeStart)
    if (!comment) {
      return undefined
    }

    const parsed = parseJSDoc(comment.value)
    const hasContent =
      parsed.description !== undefined ||
      Object.keys(parsed.params).length > 0 ||
      parsed.returns !== undefined ||
      parsed.throws.length > 0

    return hasContent ? parsed : undefined
  }

  getLeadingDescription(nodeStart: number | undefined): string | undefined {
    return this.getLeadingJSDoc(nodeStart)?.description
  }

  private findLeadingComment(nodeStart: number | undefined): BlockComment | undefined {
    if (nodeStart === undefined) {
      return undefined
    }

    let best: BlockComment | undefined

    for (const comment of this.blockComments) {
      if (comment.end > nodeStart) {
        continue
      }

      if (!isLeadingCommentGap(this.source, comment.end, nodeStart)) {
        continue
      }

      if (!best || comment.end > best.end) {
        best = comment
      }
    }

    return best
  }
}

export function createCommentIndex(parsed: ParsedFile): CommentIndex {
  return new CommentIndex(parsed.comments, parsed.source)
}
