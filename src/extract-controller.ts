import type { AstNode } from './ast.js'
import {
  getDecoratorArg,
  getDecoratorName,
  getIdentifierName,
  typeNodeToRef,
  unwrapPromiseType,
} from './ast.js'
import { createCommentIndex } from './jsdoc.js'
import { parseTypeScriptFile } from './parse-file.js'
import type { OpenApiGenConfig } from './config.js'
import { inferTagsFromControllerPath } from './infer-tags.js'
import { expandParamDtoProperties } from './expand-param-dto.js'
import {
  inferGuardErrors,
  inferSuccessStatusCode,
  inferThrownExceptions,
  type InferredGuardError,
} from './infer-errors.js'
import { inferRouteSecurity } from './infer-security.js'
import type { ControllerRoute, OpenApiParameter, TypeRef } from './types.js'

function mergeGuardErrors(
  classDecorators: AstNode[] | undefined,
  methodDecorators: AstNode[] | undefined,
  guardStatusCodes?: Record<string, string>,
): InferredGuardError[] {
  const merged = new Map<string, InferredGuardError>()

  for (const error of [
    ...inferGuardErrors(classDecorators, guardStatusCodes),
    ...inferGuardErrors(methodDecorators, guardStatusCodes),
  ]) {
    merged.set(error.statusCode, error)
  }

  return [...merged.values()]
}

const HTTP_DECORATORS = new Set(['Get', 'Post', 'Put', 'Patch', 'Delete'])

function paramDecoratorName(decorator: AstNode): string | undefined {
  const name = getDecoratorName(decorator)
  if (name === 'Query' || name === 'Param') {
    return getDecoratorArg(decorator, 0)
  }

  return undefined
}

function extractParameters(
  params: AstNode[] | undefined,
  controllerPath: string,
  projectRoot?: string,
): OpenApiParameter[] {
  const parameters: OpenApiParameter[] = []

  for (const param of params ?? []) {
    if (param.type !== 'Identifier') {
      continue
    }

    const decorator = param.decorators?.find((item: AstNode) => {
      const name = getDecoratorName(item)
      return name === 'Query' || name === 'Param'
    })

    if (!decorator) {
      continue
    }

    const decoratorType = getDecoratorName(decorator)
    const explicitParamName = paramDecoratorName(decorator)

    if (decoratorType === 'Param' && !explicitParamName && projectRoot) {
      const typeRef = typeNodeToRef(param.typeAnnotation)
      if (typeRef?.kind === 'reference') {
        parameters.push(...expandParamDtoProperties(typeRef.name, controllerPath, projectRoot))
        continue
      }
    }

    const paramName = explicitParamName ?? getIdentifierName(param)
    if (!paramName || !decoratorType) {
      continue
    }

    const typeRef = typeNodeToRef(param.typeAnnotation)
    const schemaType = typeRef?.kind === 'primitive' ? typeRef.type : 'string'

    parameters.push({
      name: paramName,
      variableName: getIdentifierName(param),
      in: decoratorType === 'Param' ? 'path' : 'query',
      required: decoratorType === 'Param' ? true : !param.optional,
      schema: { type: schemaType },
    })
  }

  return parameters
}

function extractRequestBody(
  params: AstNode[] | undefined,
): { type: TypeRef; required: boolean; variableName?: string } | undefined {
  for (const param of params ?? []) {
    if (param.type !== 'Identifier') {
      continue
    }

    const bodyDecorator = param.decorators?.find(
      (item: AstNode) => getDecoratorName(item) === 'Body',
    )

    if (!bodyDecorator) {
      continue
    }

    const typeRef = typeNodeToRef(param.typeAnnotation)
    if (!typeRef) {
      continue
    }

    return { type: typeRef, required: !param.optional, variableName: getIdentifierName(param) }
  }

  return undefined
}

function joinPaths(base: string, sub: string): string {
  const normalizedBase = base.startsWith('/') ? base : `/${base}`
  if (!sub || sub === '/') {
    return normalizedBase
  }

  const normalizedSub = sub.startsWith('/') ? sub : `/${sub}`
  const combined = `${normalizedBase}${normalizedSub}`.replace(/\/+/g, '/')
  return combined.replace(/:([a-zA-Z0-9_-]+)/g, '{$1}').replace(/\*([a-zA-Z0-9_-]+)/g, '{$1}')
}

function extractReturnType(method: AstNode): TypeRef | undefined {
  const fn = method.value
  const unwrapped = unwrapPromiseType(fn?.returnType)
  return typeNodeToRef(unwrapped)
}

function extractRoutesFromControllerClass(
  classNode: AstNode,
  controllerPath: string,
  options: {
    tags: string[]
    projectRoot?: string
    config: OpenApiGenConfig
    commentIndex: ReturnType<typeof createCommentIndex>
  },
): ControllerRoute[] {
  const { tags, projectRoot, config, commentIndex } = options
  const controllerClassName = getIdentifierName(classNode.id) ?? 'Controller'

  const controllerDecorator = classNode.decorators?.find(
    (decorator: AstNode) => getDecoratorName(decorator) === 'Controller',
  )
  const basePath = getDecoratorArg(controllerDecorator, 0) ?? ''

  const routes: ControllerRoute[] = []

  for (const member of classNode.body?.body ?? []) {
    if (member.type !== 'MethodDefinition' || member.kind !== 'method' || member.key?.name === 'constructor') {
      continue
    }

    const httpDecorator = member.decorators?.find((decorator: AstNode) =>
      HTTP_DECORATORS.has(getDecoratorName(decorator) ?? ''),
    )

    const httpMethod = getDecoratorName(httpDecorator)?.toLowerCase() as ControllerRoute['method'] | undefined
    if (!httpMethod) {
      continue
    }

    const subPath = getDecoratorArg(httpDecorator, 0) ?? ''
    const versionDecorator = member.decorators?.find(
      (decorator: AstNode) => getDecoratorName(decorator) === 'Version',
    )
    const version = getDecoratorArg(versionDecorator, 0)
    const methodName = getIdentifierName(member.key) ?? 'operation'
    const operationId = `${controllerClassName}_${methodName}`
    const responseType = extractReturnType(member)

    if (!responseType) {
      throw new Error(`Missing return type on ${methodName} in ${controllerPath}`)
    }

    const parameters = extractParameters(member.value?.params, controllerPath, projectRoot)
    const requestBody = extractRequestBody(member.value?.params)
    if (version && config.versionHeader) {
      parameters.push({
        name: config.versionHeader,
        in: 'header',
        required: true,
        schema: { type: 'string', enum: [version] },
      })
    }

    const jsdoc = commentIndex.getLeadingJSDoc(member.start)

    routes.push({
      method: httpMethod,
      path: joinPaths(basePath, subPath),
      operationId,
      parameters,
      requestBodyType: requestBody?.type,
      requestBodyRequired: requestBody?.required,
      requestBodyVariableName: requestBody?.variableName,
      responseType,
      tags,
      controllerFile: controllerPath,
      version,
      description: jsdoc?.description,
      jsdoc,
      successStatusCode: inferSuccessStatusCode(member.decorators),
      inferredThrows: inferThrownExceptions(member.value?.body),
      guardErrors: mergeGuardErrors(classNode.decorators, member.decorators, config.guardStatusCodes),
      security: inferRouteSecurity(classNode.decorators, member.decorators, config),
    })
  }

  return routes
}

function findExportedControllerClasses(programBody: AstNode[]): AstNode[] {
  return programBody
    .filter(
      (node) =>
        node.type === 'ExportNamedDeclaration' && node.declaration?.type === 'ClassDeclaration',
    )
    .map((node) => node.declaration as AstNode)
}

export function extractControllerRoutes(
  controllerPath: string,
  options?: { tags?: string[]; projectRoot?: string; config?: OpenApiGenConfig },
): ControllerRoute[] {
  const projectRoot = options?.projectRoot
  const config = options?.config ?? {}
  const tags =
    options?.tags ??
    (projectRoot ? inferTagsFromControllerPath(controllerPath, projectRoot, config) : ['api'])
  const parsed = parseTypeScriptFile(controllerPath)
  const { program } = parsed
  const commentIndex = createCommentIndex(parsed)
  const controllerClasses = findExportedControllerClasses(program.body as AstNode[])

  if (controllerClasses.length === 0) {
    throw new Error(`No exported controller class found in ${controllerPath}`)
  }

  return controllerClasses.flatMap((classNode) =>
    extractRoutesFromControllerClass(classNode, controllerPath, {
      tags,
      projectRoot,
      config,
      commentIndex,
    }),
  )
}
