import type { AstNode } from './ast.js'
import { getConstLiteralValue, getIdentifierName, typeNodeToRef } from './ast.js'
import {
  enumDeclarationToSchema,
  extractConstAssertionValues,
  indexedConstAccessToSchema,
  resolveConstValues,
  valuesToEnumSchema,
} from './const-enums.js'
import { createCommentIndex } from './jsdoc.js'
import { parseTypeScriptFile } from './parse-file.js'
import { collectImports, resolveTypeSource } from './resolve-imports.js'
import type { JsonSchema, TypeRef } from './types.js'
import { applyClassValidatorDecorators, hasExcludeDecorator } from './class-validator.js'
import {
  buildGenericSchemaName,
  getTypeParameterNames,
  typeArgumentsFromAst,
} from './generic-types.js'
import {
  extractUnionLiteralKeys,
  materializeObjectSchema,
  mergeObjectSchemas,
  resolveUtilityTypeSchema,
  UTILITY_TYPE_NAMES,
} from './utility-types.js'

function withNullable(schema: JsonSchema): JsonSchema {
  if (schema.$ref) {
    return { allOf: [{ $ref: schema.$ref }], nullable: true }
  }

  return { ...schema, nullable: true }
}

export class SchemaRegistry {
  private readonly schemas = new Map<string, JsonSchema>()
  private readonly pending = new Set<string>()
  private readonly projectRoot: string

  constructor(projectRoot: string) {
    this.projectRoot = projectRoot
  }

  getSchemas(): Record<string, JsonSchema> {
    return Object.fromEntries(this.schemas.entries())
  }

  resolveEntryTypes(entryTypes: Array<{ name: string; fromFile: string }>): void {
    for (const entry of entryTypes) {
      this.ensureType(entry.name, entry.fromFile)
    }
  }

  typeRefToSchema(typeRef: TypeRef, fromFile: string): JsonSchema | undefined {
    switch (typeRef.kind) {
      case 'void':
        return undefined
      case 'null':
        return { nullable: true }
      case 'primitive':
        return { type: typeRef.type }
      case 'array':
        return { type: 'array', items: this.typeRefToSchema(typeRef.element, fromFile) ?? { type: 'object' } }
      case 'union': {
        const variants = typeRef.members
          .map((member) => this.typeRefToSchema(member, fromFile))
          .filter((schema): schema is JsonSchema => schema !== undefined)

        return variants.length === 1 ? variants[0] : { oneOf: variants }
      }
      case 'inline':
        return typeRef.schema
      case 'reference': {
        if (typeRef.typeArguments && typeRef.typeArguments.length > 0) {
          if (this.isGenericClass(typeRef.name, fromFile)) {
            return this.instantiateGenericReference(typeRef.name, typeRef.typeArguments, fromFile)
          }
        }

        this.ensureType(typeRef.name, fromFile)
        const registered = this.schemas.get(typeRef.name)
        if (registered) {
          return { $ref: `#/components/schemas/${typeRef.name}` }
        }

        return { type: 'object', additionalProperties: true }
      }
    }
  }

  private isGenericClass(typeName: string, fromFile: string): boolean {
    const source = resolveTypeSource(typeName, fromFile, this.projectRoot)
    if (!source) {
      return false
    }

    const exportNode = this.findDeclarationInFile(
      parseTypeScriptFile(source.filePath).program.body as AstNode[],
      source.exportedName,
    )

    return Boolean(
      exportNode?.type === 'ClassDeclaration' && getTypeParameterNames(exportNode).length > 0,
    )
  }

  private ensureType(typeName: string, fromFile: string): void {
    if (this.schemas.has(typeName) || this.pending.has(typeName)) {
      return
    }

    const source = resolveTypeSource(typeName, fromFile, this.projectRoot)
    if (!source) {
      this.schemas.set(typeName, { type: 'object', additionalProperties: true })
      return
    }

    this.pending.add(typeName)

    const { program } = parseTypeScriptFile(source.filePath)
    const exportNode = this.findDeclarationInFile(program.body as AstNode[], source.exportedName)

    if (!exportNode) {
      this.schemas.set(typeName, { type: 'object', additionalProperties: true })
      this.pending.delete(typeName)
      return
    }

    if (exportNode.type === 'ClassDeclaration' && getTypeParameterNames(exportNode).length > 0) {
      this.pending.delete(typeName)
      return
    }

    const schema = this.declarationToSchema(exportNode, source.filePath, typeName)
    this.schemas.set(typeName, schema)
    this.pending.delete(typeName)
  }

  private findDeclarationInFile(programBody: AstNode[], typeName: string): AstNode | undefined {
    for (const node of programBody) {
      if (node.type === 'ExportNamedDeclaration' && node.declaration) {
        if (getIdentifierName(node.declaration.id) === typeName) {
          return node.declaration
        }
      }

      if (node.type === 'TSEnumDeclaration' && getIdentifierName(node.id) === typeName) {
        return node
      }

      if (node.type === 'ExportNamedDeclaration' && node.declaration?.type === 'VariableDeclaration') {
        for (const declarator of node.declaration.declarations ?? []) {
          if (getIdentifierName(declarator.id) === typeName) {
            return declarator
          }
        }
      }

      if (node.type === 'VariableDeclaration') {
        for (const declarator of node.declarations ?? []) {
          if (getIdentifierName(declarator.id) === typeName) {
            return declarator
          }
        }
      }

      if (
        (node.type === 'ClassDeclaration' ||
          node.type === 'TSInterfaceDeclaration' ||
          node.type === 'TSTypeAliasDeclaration') &&
        getIdentifierName(node.id) === typeName
      ) {
        return node
      }
    }

    return undefined
  }

  private declarationToSchema(node: AstNode, filePath: string, schemaName: string): JsonSchema {
    const commentIndex = createCommentIndex(parseTypeScriptFile(filePath))

    switch (node.type) {
      case 'ClassDeclaration':
        return this.classToSchema(node, filePath, commentIndex)
      case 'TSInterfaceDeclaration':
        return this.interfaceToSchema(node, filePath, commentIndex)
      case 'TSTypeAliasDeclaration':
        return this.typeAliasToSchema(node, filePath, schemaName, commentIndex)
      case 'TSEnumDeclaration':
        return enumDeclarationToSchema(node)
      default:
        if (node.type === 'VariableDeclarator') {
          const values = extractConstAssertionValues(node.init)
          if (values) {
            return valuesToEnumSchema(values)
          }
        }

        return { type: 'object', additionalProperties: true }
    }
  }

  private withDescription(schema: JsonSchema, description: string | undefined): JsonSchema {
    return description ? { ...schema, description } : schema
  }

  private getExtendsNames(node: AstNode): string[] {
    return (node.extends ?? [])
      .map((heritage: AstNode) => getIdentifierName(heritage.expression))
      .filter((name: string | undefined): name is string => Boolean(name))
  }

  private ownObjectSchema(
    properties: Record<string, JsonSchema>,
    required: string[],
  ): JsonSchema | undefined {
    if (Object.keys(properties).length === 0) {
      return undefined
    }

    return {
      type: 'object',
      properties,
      ...(required.length > 0 ? { required } : {}),
    }
  }

  private schemaWithExtends(
    parentNames: string[],
    properties: Record<string, JsonSchema>,
    required: string[],
    filePath: string,
    description: string | undefined,
    parentSchemas: JsonSchema[] = [],
  ): JsonSchema {
    for (const parentName of parentNames) {
      this.ensureType(parentName, filePath)
    }

    const allOf: JsonSchema[] = [
      ...parentNames.map((parentName) => ({ $ref: `#/components/schemas/${parentName}` })),
      ...parentSchemas,
    ]

    const ownSchema = this.ownObjectSchema(properties, required)

    if (allOf.length === 0) {
      return this.withDescription(
        ownSchema ?? { type: 'object', properties: {} },
        description,
      )
    }

    if (ownSchema) {
      allOf.push(ownSchema)
    }

    if (!ownSchema && allOf.length === 1) {
      return this.withDescription(allOf[0], description)
    }

    return this.withDescription({ allOf }, description)
  }

  private instantiateGenericReference(
    name: string,
    typeArguments: TypeRef[],
    fromFile: string,
  ): JsonSchema {
    const schemaName = buildGenericSchemaName(name, typeArguments)

    if (this.schemas.has(schemaName)) {
      return { $ref: `#/components/schemas/${schemaName}` }
    }

    if (this.pending.has(schemaName)) {
      return { $ref: `#/components/schemas/${schemaName}` }
    }

    const source = resolveTypeSource(name, fromFile, this.projectRoot)
    if (!source) {
      return { type: 'object', additionalProperties: true }
    }

    const exportNode = this.findDeclarationInFile(
      parseTypeScriptFile(source.filePath).program.body as AstNode[],
      source.exportedName,
    )

    if (!exportNode || exportNode.type !== 'ClassDeclaration') {
      return { type: 'object', additionalProperties: true }
    }

    const typeParamNames = getTypeParameterNames(exportNode)
    if (typeParamNames.length === 0) {
      this.ensureType(name, fromFile)
      return { $ref: `#/components/schemas/${name}` }
    }

    const substitutions = new Map<string, TypeRef>()
    for (let index = 0; index < typeParamNames.length; index += 1) {
      const typeArg = typeArguments[index]
      if (typeArg) {
        substitutions.set(typeParamNames[index], typeArg)
      }
    }

    this.pending.add(schemaName)

    const commentIndex = createCommentIndex(parseTypeScriptFile(source.filePath))
    const { properties, required } = this.collectClassMemberProperties(
      exportNode,
      source.filePath,
      commentIndex,
      substitutions,
    )

    const parentSchemas = this.resolveClassParentSchemas(exportNode, source.filePath, substitutions)
    const schema = this.schemaWithExtends(
      [],
      properties,
      required,
      source.filePath,
      commentIndex.getLeadingDescription(exportNode.start),
      parentSchemas,
    )

    this.schemas.set(schemaName, schema)
    this.pending.delete(schemaName)

    return { $ref: `#/components/schemas/${schemaName}` }
  }

  private resolveClassParentSchemas(
    node: AstNode,
    filePath: string,
    typeSubstitutions?: Map<string, TypeRef>,
  ): JsonSchema[] {
    const parentName = getIdentifierName(node.superClass)
    if (!parentName) {
      return []
    }

    const parentTypeArgs = typeArgumentsFromAst(node.superTypeArguments, typeNodeToRef)
    if (parentTypeArgs.length > 0) {
      return [this.instantiateGenericReference(parentName, parentTypeArgs, filePath)]
    }

    this.ensureType(parentName, filePath)
    return [{ $ref: `#/components/schemas/${parentName}` }]
  }

  private collectClassMemberProperties(
    node: AstNode,
    filePath: string,
    commentIndex: ReturnType<typeof createCommentIndex>,
    typeSubstitutions?: Map<string, TypeRef>,
  ): { properties: Record<string, JsonSchema>; required: string[] } {
    const properties: Record<string, JsonSchema> = {}
    const required: string[] = []

    const addProperty = (
      propertyName: string,
      member: AstNode,
      typeAnnotation: AstNode | null | undefined,
      optional: boolean,
      decorators: AstNode[] | undefined,
      memberStart: number,
    ) => {
      if (hasExcludeDecorator(decorators)) {
        return
      }

      const constValue = getConstLiteralValue(member.value)
      if (constValue !== undefined && typeAnnotation == null) {
        properties[propertyName] = { type: typeof constValue, enum: [constValue] }
        if (!optional) {
          required.push(propertyName)
        }
        return
      }

      const propertySchema = this.typeAnnotationToSchema(typeAnnotation, filePath, typeSubstitutions)
      const validator = applyClassValidatorDecorators(propertySchema, decorators, {
        filePath,
        projectRoot: this.projectRoot,
        resolveEnumSchema: (enumName) => {
          this.ensureType(enumName, filePath)
          return this.schemas.get(enumName)
        },
      })

      if (validator.excluded) {
        return
      }

      const propertyDescription = commentIndex.getLeadingDescription(memberStart)
      properties[propertyName] = this.withDescription(validator.schema, propertyDescription)

      const isRequired =
        validator.optional === false || (validator.optional !== true && !optional)

      if (isRequired) {
        required.push(propertyName)
      }
    }

    for (const member of node.body?.body ?? []) {
      if (member.type === 'PropertyDefinition') {
        const propertyName = getIdentifierName(member.key)
        if (!propertyName) {
          continue
        }

        addProperty(
          propertyName,
          member,
          member.typeAnnotation,
          Boolean(member.optional),
          member.decorators,
          member.start,
        )
        continue
      }

      if (member.type === 'MethodDefinition' && member.kind === 'constructor') {
        for (const param of member.value?.params ?? []) {
          if (param.type !== 'TSParameterProperty') {
            continue
          }

          const parameter = param.parameter
          const propertyName = getIdentifierName(parameter)
          if (!propertyName) {
            continue
          }

          addProperty(
            propertyName,
            parameter,
            parameter.typeAnnotation,
            Boolean(parameter.optional),
            param.decorators ?? parameter.decorators,
            param.start,
          )
        }
      }
    }

    return { properties, required }
  }

  private classToSchema(
    node: AstNode,
    filePath: string,
    commentIndex: ReturnType<typeof createCommentIndex>,
  ): JsonSchema {
    const parentName = getIdentifierName(node.superClass)
    const parentTypeArgs = typeArgumentsFromAst(node.superTypeArguments, typeNodeToRef)

    let parentNames: string[] = []
    let parentSchemas: JsonSchema[] = []

    if (parentName && parentTypeArgs.length > 0) {
      parentSchemas = [this.instantiateGenericReference(parentName, parentTypeArgs, filePath)]
    } else if (parentName) {
      parentNames = [parentName]
    }

    const { properties, required } = this.collectClassMemberProperties(
      node,
      filePath,
      commentIndex,
    )

    return this.schemaWithExtends(
      parentNames,
      properties,
      required,
      filePath,
      commentIndex.getLeadingDescription(node.start),
      parentSchemas,
    )
  }

  private interfaceToSchema(
    node: AstNode,
    filePath: string,
    commentIndex: ReturnType<typeof createCommentIndex>,
  ): JsonSchema {
    const properties: Record<string, JsonSchema> = {}
    const required: string[] = []
    const parentNames = this.getExtendsNames(node)

    for (const member of node.body?.body ?? []) {
      if (member.type !== 'TSPropertySignature') {
        continue
      }

      const propertyName = getIdentifierName(member.key)
      if (!propertyName) {
        continue
      }

      const propertySchema = this.typeAnnotationToSchema(member.typeAnnotation, filePath)
      const propertyDescription = commentIndex.getLeadingDescription(member.start)
      properties[propertyName] = this.withDescription(propertySchema, propertyDescription)

      if (!member.optional) {
        required.push(propertyName)
      }
    }

    return this.schemaWithExtends(
      parentNames,
      properties,
      required,
      filePath,
      commentIndex.getLeadingDescription(node.start),
    )
  }

  private typeLiteralToSchema(
    node: AstNode,
    filePath: string,
    commentIndex: ReturnType<typeof createCommentIndex>,
  ): JsonSchema {
    const properties: Record<string, JsonSchema> = {}
    const required: string[] = []

    for (const member of node.members ?? []) {
      if (member.type !== 'TSPropertySignature') {
        continue
      }

      const propertyName = getIdentifierName(member.key)
      if (!propertyName) {
        continue
      }

      const propertySchema = this.typeAnnotationToSchema(member.typeAnnotation, filePath)
      const propertyDescription = commentIndex.getLeadingDescription(member.start)
      properties[propertyName] = this.withDescription(propertySchema, propertyDescription)

      if (!member.optional) {
        required.push(propertyName)
      }
    }

    return {
      type: 'object',
      properties,
      ...(required.length > 0 ? { required } : {}),
    }
  }

  private typeAliasToSchema(
    node: AstNode,
    filePath: string,
    schemaName: string,
    commentIndex: ReturnType<typeof createCommentIndex>,
  ): JsonSchema {
    const annotation = node.typeAnnotation
    const indexedConst = indexedConstAccessToSchema(annotation, filePath)

    if (indexedConst) {
      return this.withDescription(indexedConst, commentIndex.getLeadingDescription(node.start))
    }

    if (annotation?.type === 'TSTypeLiteral') {
      return this.typeLiteralToSchema(annotation, filePath, commentIndex)
    }

    if (annotation?.type === 'TSUnionType') {
      const refs = annotation.types
        .map((member: AstNode) => this.typeNodeToSchema(member, filePath))
        .filter((schema: JsonSchema | undefined): schema is JsonSchema => schema !== undefined)

      if (refs.every((schema: JsonSchema) => schema.$ref)) {
        return { oneOf: refs }
      }

      return { oneOf: refs }
    }

    const schema = this.typeNodeToSchema(annotation, filePath)
    return this.withDescription(
      schema ?? { type: 'object', additionalProperties: true },
      commentIndex.getLeadingDescription(node.start),
    )
  }

  private typeAnnotationToSchema(
    typeAnnotation: AstNode | null | undefined,
    filePath: string,
    typeSubstitutions?: Map<string, TypeRef>,
  ): JsonSchema {
    const node = typeAnnotation?.type === 'TSTypeAnnotation' ? typeAnnotation.typeAnnotation : typeAnnotation
    return this.typeNodeToSchema(node, filePath, typeSubstitutions) ?? { type: 'object', additionalProperties: true }
  }

  private materializeSchema(schema: JsonSchema, fromFile: string): JsonSchema {
    return materializeObjectSchema(schema, (typeName) => {
      this.ensureType(typeName, fromFile)
      return this.schemas.get(typeName)
    })
  }

  private tryResolveUtilityType(
    utilityName: string,
    params: AstNode[],
    fromFile: string,
  ): JsonSchema | undefined {
    if (!UTILITY_TYPE_NAMES.has(utilityName)) {
      return undefined
    }

    return resolveUtilityTypeSchema(utilityName, params, {
      resolveType: (param) => {
        const schema = this.typeNodeToSchema(param, fromFile)
        if (!schema) {
          return undefined
        }

        return this.materializeSchema(schema, fromFile)
      },
      resolveRawType: (param) => this.typeNodeToSchema(param, fromFile),
    })
  }

  private resolveMappedTypeKeys(constraint: AstNode | null | undefined, filePath: string): string[] {
    if (!constraint) {
      return []
    }

    if (constraint.type === 'TSUnionType') {
      return extractUnionLiteralKeys(constraint)
    }

    if (constraint.type === 'TSTypeReference') {
      const name = getIdentifierName(constraint.typeName)
      if (!name) {
        return []
      }

      const source = resolveTypeSource(name, filePath, this.projectRoot)
      if (!source) {
        return []
      }

      const { program } = parseTypeScriptFile(source.filePath)
      const declaration = this.findDeclarationInFile(program.body as AstNode[], source.exportedName)
      if (!declaration || declaration.type !== 'TSTypeAliasDeclaration') {
        return []
      }

      return this.resolveMappedTypeKeys(declaration.typeAnnotation, source.filePath)
    }

    return []
  }

  private mappedTypeToSchema(
    node: AstNode,
    filePath: string,
    typeSubstitutions?: Map<string, TypeRef>,
  ): JsonSchema {
    const keys = this.resolveMappedTypeKeys(node.constraint, filePath)
    const valueSchema =
      this.typeNodeToSchema(node.typeAnnotation, filePath, typeSubstitutions) ??
      { type: 'object', additionalProperties: true }

    if (keys.length === 0) {
      return { type: 'object', additionalProperties: valueSchema }
    }

    const properties = Object.fromEntries(keys.map((key) => [key, valueSchema]))
    const required = node.optional ? [] : keys

    return {
      type: 'object',
      properties,
      ...(required.length > 0 ? { required } : {}),
    }
  }

  private intersectionTypeToSchema(
    node: AstNode,
    filePath: string,
    typeSubstitutions?: Map<string, TypeRef>,
  ): JsonSchema {
    const memberSchemas = (node.types ?? [])
      .map((member: AstNode) => this.typeNodeToSchema(member, filePath, typeSubstitutions))
      .filter((schema: JsonSchema | undefined): schema is JsonSchema => schema !== undefined)

    if (memberSchemas.length === 0) {
      return { type: 'object', additionalProperties: true }
    }

    if (memberSchemas.length === 1) {
      return memberSchemas[0]
    }

    const materialized = memberSchemas.map((schema: JsonSchema) =>
      this.materializeSchema(schema, filePath),
    )
    const merged = mergeObjectSchemas(materialized)

    if (merged.properties && Object.keys(merged.properties).length > 0) {
      return merged
    }

    return { allOf: memberSchemas }
  }

  private typeNodeToSchema(
    node: AstNode | null | undefined,
    filePath: string,
    typeSubstitutions?: Map<string, TypeRef>,
  ): JsonSchema | undefined {
    if (!node) {
      return undefined
    }

    switch (node.type) {
      case 'TSStringKeyword':
        return { type: 'string' }
      case 'TSNumberKeyword':
        return { type: 'number' }
      case 'TSBooleanKeyword':
        return { type: 'boolean' }
      case 'TSArrayType':
        return {
          type: 'array',
          items:
            this.typeNodeToSchema(node.elementType, filePath, typeSubstitutions) ?? { type: 'object' },
        }
      case 'TSTypeReference': {
        const name = getIdentifierName(node.typeName)
        if (!name) {
          return { type: 'object', additionalProperties: true }
        }

        if (typeSubstitutions?.has(name) && !node.typeArguments?.params?.length) {
          return this.typeRefToSchema(typeSubstitutions.get(name)!, filePath)
        }

        const utilityParams = node.typeArguments?.params ?? []
        const utilitySchema = this.tryResolveUtilityType(name, utilityParams, filePath)
        if (utilitySchema) {
          return utilitySchema
        }

        const typeArgs = typeArgumentsFromAst(node.typeArguments, typeNodeToRef)
        if (typeArgs.length > 0 && this.isGenericClass(name, filePath)) {
          return this.instantiateGenericReference(name, typeArgs, filePath)
        }

        if (name === 'Date') {
          return { type: 'string', format: 'date-time' }
        }

        if (name === 'Map' || name === 'Set') {
          return { type: 'object', additionalProperties: true }
        }

        this.ensureType(name, filePath)
        const registered = this.schemas.get(name)
        if (registered) {
          return { $ref: `#/components/schemas/${name}` }
        }

        return { type: 'object', additionalProperties: true }
      }
      case 'TSUnknownKeyword':
      case 'TSAnyKeyword':
        return { type: 'object', additionalProperties: true }
      case 'TSUnionType': {
        const literalValues = node.types
          .map((member: AstNode) => getConstLiteralValue(member))
          .filter((value: unknown) => value !== undefined)

        if (literalValues.length === node.types.length) {
          return { type: typeof literalValues[0], enum: literalValues }
        }

        const nonNullTypes = node.types.filter(
          (member: AstNode) => member.type !== 'TSNullKeyword' && member.type !== 'TSUndefinedKeyword',
        )
        const hasNull = nonNullTypes.length < node.types.length

        const variants = nonNullTypes
          .map((member: AstNode) => this.typeNodeToSchema(member, filePath, typeSubstitutions))
          .filter((schema: JsonSchema | undefined): schema is JsonSchema => schema !== undefined)

        if (variants.length === 0) {
          return { type: 'object', additionalProperties: true }
        }

        if (variants.length === 1) {
          return hasNull ? withNullable(variants[0]) : variants[0]
        }

        const unionSchema = { oneOf: variants }
        return hasNull ? withNullable(unionSchema) : unionSchema
      }
      case 'TSTypeLiteral':
        return this.typeLiteralToSchema(node, filePath, createCommentIndex(parseTypeScriptFile(filePath)))
      case 'TSIntersectionType':
        return this.intersectionTypeToSchema(node, filePath, typeSubstitutions)
      case 'TSMappedType':
        return this.mappedTypeToSchema(node, filePath, typeSubstitutions)
      case 'TSTypeQuery': {
        const constName = getIdentifierName(node.exprName)
        if (!constName) {
          return undefined
        }

        const values = resolveConstValues(constName, filePath)
        return values ? valuesToEnumSchema(values) : undefined
      }
      case 'TSIndexedAccessType':
        return indexedConstAccessToSchema(node, filePath)
      case 'TSLiteralType':
        return { type: typeof node.literal?.value, enum: [node.literal?.value] }
      case 'TSUndefinedKeyword':
      case 'TSNullKeyword':
        return undefined
      default:
        return { type: 'object', additionalProperties: true }
    }
  }
}
