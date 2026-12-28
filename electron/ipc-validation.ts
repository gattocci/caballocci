const platforms = ['instagram', 'facebook', 'x'] as const
const contentTypes = ['reel', 'carousel', 'story', 'post', 'thread'] as const
const postStatuses = ['idea', 'draft', 'review', 'approved', 'scheduled', 'published', 'archived'] as const
const ideaStatuses = ['inbox', 'developing', 'ready', 'converted', 'archived'] as const
const ideaPriorities = ['low', 'normal', 'high'] as const
const mediaKinds = ['image', 'video', 'document'] as const
const mediaModes = ['copy', 'reference'] as const
const conceptNodeKinds = ['idea', 'post', 'resource'] as const
const conceptRelations = ['references', 'depends_on', 'related', 'develops', 'example_of', 'requires', 'contradicts'] as const
const sourceMethods = ['GET', 'POST'] as const
const sourceFormats = ['json', 'ndjson', 'csv'] as const
const sourceAuthTypes = ['none', 'apiKey', 'bearer', 'basic'] as const
const sourceImportModes = ['post', 'idea', 'both'] as const

function invalid(field: string): never {
  throw new TypeError(`Argumento IPC no valido: ${field}`)
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) invalid(field)
  return value as Record<string, unknown>
}

function text(value: unknown, field: string, maxLength: number, allowEmpty = true): string {
  if (typeof value !== 'string' || value.length > maxLength || (!allowEmpty && value.trim().length === 0)) invalid(field)
  return value
}

function optionalId(value: unknown, field = 'id'): string | undefined {
  if (value === undefined || value === null || value === '') return undefined
  return text(value, field, 128, false)
}

function enumValue<T extends string>(value: unknown, field: string, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) invalid(field)
  return value as T
}

function stringList(value: unknown, field: string, maxItems: number, itemMaxLength: number): string[] {
  if (!Array.isArray(value) || value.length > maxItems) invalid(field)
  return value.map((item, index) => text(item, `${field}[${index}]`, itemMaxLength, false))
}

function mediaAsset(value: unknown, index: number) {
  const asset = record(value, `media[${index}]`)
  const size = asset.size
  if (typeof size !== 'number' || !Number.isFinite(size) || size < 0 || size > Number.MAX_SAFE_INTEGER) invalid(`media[${index}].size`)
  return {
    id: text(asset.id, `media[${index}].id`, 128, false),
    ...(asset.sourceId === undefined ? {} : { sourceId: text(asset.sourceId, `media[${index}].sourceId`, 128, false) }),
    name: text(asset.name, `media[${index}].name`, 512, false),
    kind: enumValue(asset.kind, `media[${index}].kind`, mediaKinds),
    size,
    mode: enumValue(asset.mode, `media[${index}].mode`, mediaModes),
    ...(asset.presentationRole === undefined ? {} : { presentationRole: enumValue(asset.presentationRole, `media[${index}].presentationRole`, ['representative', 'cover', 'slide', 'closing', 'other'] as const) }),
    ...(asset.sequence === undefined ? {} : { sequence: asset.sequence === null ? null : typeof asset.sequence === 'number' && Number.isInteger(asset.sequence) && asset.sequence >= 0 && asset.sequence <= 10000 ? asset.sequence : invalid(`media[${index}].sequence`) }),
  }
}

function ideaBlock(value: unknown, index: number) {
  const block = record(value, `ideaBlocks[${index}]`)
  return {
    id: text(block.id, `ideaBlocks[${index}].id`, 128, false),
    title: text(block.title, `ideaBlocks[${index}].title`, 160),
    text: text(block.text, `ideaBlocks[${index}].text`, 10_000),
  }
}

function distributionTarget(value: unknown, index: number) {
  const target = record(value, `distribution[${index}]`)
  const status = ['pending', 'preparing', 'scheduled', 'published', 'not_applicable', 'failed'] as const
  return {
    id: text(target.id, `distribution[${index}].id`, 128, false),
    name: text(target.name, `distribution[${index}].name`, 200, false),
    status: enumValue(target.status, `distribution[${index}].status`, status),
    scheduledAt: target.scheduledAt == null ? null : text(target.scheduledAt, `distribution[${index}].scheduledAt`, 64),
    url: target.url == null ? undefined : text(target.url, `distribution[${index}].url`, 2_000),
    note: target.note == null ? undefined : text(target.note, `distribution[${index}].note`, 10_000),
  }
}

export function validatePostInput(value: unknown): Record<string, unknown> {
  const post = record(value, 'post')
  const durationMinutes = post.durationMinutes
  if (typeof durationMinutes !== 'number' || !Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 10_080) {
    invalid('post.durationMinutes')
  }

  let scheduledAt: string | null = null
  if (post.scheduledAt !== null && post.scheduledAt !== undefined && post.scheduledAt !== '') {
    scheduledAt = text(post.scheduledAt, 'post.scheduledAt', 64, false)
    if (Number.isNaN(Date.parse(scheduledAt))) invalid('post.scheduledAt')
  }

  const color = text(post.color, 'post.color', 7, false)
  if (!/^#[0-9a-f]{6}$/i.test(color)) invalid('post.color')

  const media = post.media === undefined ? [] : post.media
  if (!Array.isArray(media) || media.length > 100) invalid('post.media')
  const ideaBlocks = post.ideaBlocks === undefined ? [] : post.ideaBlocks
  if (!Array.isArray(ideaBlocks) || ideaBlocks.length > 50) invalid('post.ideaBlocks')

  const distribution = post.distribution === undefined ? [] : post.distribution
  if (!Array.isArray(distribution) || distribution.length > 100) invalid('post.distribution')
  const stackId = post.stackId === undefined ? undefined : post.stackId === null ? null : text(post.stackId, 'post.stackId', 64, false)
  const stackName = post.stackName === undefined ? undefined : post.stackName === null ? null : (() => {
    const value = text(post.stackName, 'post.stackName', 120).trim()
    return value || null
  })()
  const stackPosition = post.stackPosition === undefined ? undefined : post.stackPosition === null ? null : (() => {
    const value = post.stackPosition
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 9999) invalid('post.stackPosition')
    return value
  })()

  const validated: Record<string, unknown> = {
    title: text(post.title, 'post.title', 300),
    caption: text(post.caption, 'post.caption', 100_000),
    notes: text(post.notes, 'post.notes', 100_000),
    hashtags: stringList(post.hashtags, 'post.hashtags', 100, 100),
    mentions: stringList(post.mentions, 'post.mentions', 100, 100),
    platforms: stringList(post.platforms, 'post.platforms', 100, 64)
      .map((platform) => platform),
    distribution: distribution.map(distributionTarget),
    contentType: enumValue(post.contentType, 'post.contentType', contentTypes),
    status: enumValue(post.status, 'post.status', postStatuses),
    scheduledAt,
    durationMinutes,
    project: text(post.project, 'post.project', 200),
    color,
    media: media.map(mediaAsset),
    ideaBlocks: ideaBlocks.map(ideaBlock),
  }
  if (stackId !== undefined) validated.stackId = stackId
  if (stackPosition !== undefined) validated.stackPosition = stackPosition
  if (stackName !== undefined) validated.stackName = stackName
  const id = optionalId(post.id, 'post.id')
  if (id) validated.id = id
  return validated
}

export function validateIdeaInput(value: unknown): Record<string, unknown> {
  const idea = record(value, 'idea')
  let dueDate: string | null = null
  if (idea.dueDate !== null && idea.dueDate !== undefined && idea.dueDate !== '') {
    dueDate = text(idea.dueDate, 'idea.dueDate', 32, false)
    if (Number.isNaN(Date.parse(dueDate))) invalid('idea.dueDate')
  }
  const tags = idea.tags === undefined ? [] : idea.tags
  if (!Array.isArray(tags) || tags.length > 30) invalid('idea.tags')
  const media = idea.media === undefined ? [] : idea.media
  if (!Array.isArray(media) || media.length > 100) invalid('idea.media')
  const validated: Record<string, unknown> = {
    space: text(idea.space, 'idea.space', 200, false),
    title: text(idea.title, 'idea.title', 240),
    body: text(idea.body, 'idea.body', 20_000),
    sourceName: idea.sourceName == null ? '' : text(idea.sourceName, 'idea.sourceName', 512),
    tags: stringList(tags, 'idea.tags', 30, 80),
    media: media.map(mediaAsset),
    status: enumValue(idea.status, 'idea.status', ideaStatuses),
    priority: enumValue(idea.priority, 'idea.priority', ideaPriorities),
    dueDate,
  }
  const id = optionalId(idea.id, 'idea.id')
  if (id) validated.id = id
  return validated
}

export function validateIdeaIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length < 2 || value.length > 50) invalid('ideaIds')
  const ids = value.map((item, index) => text(item, `ideaIds[${index}]`, 128, false))
  if (new Set(ids).size !== ids.length) invalid('ideaIds')
  return ids
}

export function validateOptionalIdeaIds(value: unknown): string[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || value.length < 1 || value.length > 2_000) invalid('ideaIds')
  const ids = value.map((item, index) => text(item, `ideaIds[${index}]`, 128, false))
  if (new Set(ids).size !== ids.length) invalid('ideaIds')
  return ids
}

export function validateLimit(value: unknown): number {
  if (value === undefined) return 8
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 30) invalid('limit')
  return value
}

export function validateThreshold(value: unknown): number {
  if (value === undefined) return 0.14
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) invalid('threshold')
  return value
}

export function validateAnalysisTerms(value: unknown): string[] {
  if (value === undefined) return []
  if (!Array.isArray(value) || value.length > 100) invalid('analysisTerms')
  return value.map((term, index) => text(term, `analysisTerms[${index}]`, 80, false).trim()).filter(Boolean)
}

export function validateIdeaAnalysisOptions(value: unknown) {
  if (value === undefined) return { editorialPrefixes: [], stripColonPrefixes: true, stripBracketedText: true, stripNumbers: true, ignoreTitleNumbersInClusterNames: true, minTokenLength: 3, genericTermThreshold: 0.08 }
  const options = record(value, 'ideaAnalysisOptions')
  if (!Array.isArray(options.editorialPrefixes) || options.editorialPrefixes.length > 50) invalid('ideaAnalysisOptions.editorialPrefixes')
  const minTokenLength = options.minTokenLength
  const genericTermThreshold = options.genericTermThreshold
  if (typeof minTokenLength !== 'number' || !Number.isInteger(minTokenLength) || minTokenLength < 1 || minTokenLength > 10) invalid('ideaAnalysisOptions.minTokenLength')
  if (typeof genericTermThreshold !== 'number' || !Number.isFinite(genericTermThreshold) || genericTermThreshold < 0.01 || genericTermThreshold > 1) invalid('ideaAnalysisOptions.genericTermThreshold')
  for (const key of ['stripColonPrefixes', 'stripBracketedText', 'stripNumbers', 'ignoreTitleNumbersInClusterNames']) if (typeof options[key] !== 'boolean') invalid(`ideaAnalysisOptions.${key}`)
  return {
    editorialPrefixes: options.editorialPrefixes.map((item, index) => text(item, `ideaAnalysisOptions.editorialPrefixes[${index}]`, 80).trim()).filter(Boolean),
    stripColonPrefixes: options.stripColonPrefixes as boolean,
    stripBracketedText: options.stripBracketedText as boolean,
    stripNumbers: options.stripNumbers as boolean,
    ignoreTitleNumbersInClusterNames: options.ignoreTitleNumbersInClusterNames as boolean,
    minTokenLength,
    genericTermThreshold,
  }
}

function stringRecord(value: unknown, field: string, maxItems: number, maxLength: number): Record<string, string> {
  const object = record(value, field)
  const entries = Object.entries(object)
  if (entries.length > maxItems) invalid(field)
  return Object.fromEntries(entries.map(([key, item]) => {
    const cleanKey = text(key, `${field}.key`, 200, false)
    const cleanValue = text(item, `${field}.${cleanKey}`, maxLength)
    if (/\r|\n/.test(cleanKey) || /\r|\n/.test(cleanValue)) invalid(`${field}.${cleanKey}`)
    return [cleanKey, cleanValue]
  }))
}

export function validateSourceInput(value: unknown): Record<string, unknown> {
  const source = record(value, 'source')
  const bodyTemplate = source.bodyTemplate === null || source.bodyTemplate === undefined || source.bodyTemplate === '' ? null : text(source.bodyTemplate, 'source.bodyTemplate', 100_000)
  if (bodyTemplate) { try { JSON.parse(bodyTemplate) } catch { invalid('source.bodyTemplate') } }
  const maxRecords = source.maxRecords === undefined ? 500 : source.maxRecords
  if (typeof maxRecords !== 'number' || !Number.isInteger(maxRecords) || maxRecords < 1 || maxRecords > 10_000) invalid('source.maxRecords')
  const headers = stringRecord(source.headers === undefined ? {} : source.headers, 'source.headers', 100, 8_000)
  const authType = enumValue(source.authType || 'none', 'source.authType', sourceAuthTypes)
  const authConfig = stringRecord(source.authConfig === undefined ? {} : source.authConfig, 'source.authConfig', 20, 20_000)
  if (authType === 'bearer' && !authConfig.token?.trim()) {
    const tokenAlias = Object.keys(authConfig).find(key => /token/i.test(key) && authConfig[key].trim())
    if (tokenAlias) authConfig.token = authConfig[tokenAlias]
  }
  const hasBearerHeader = Object.entries(headers).some(([key, value]) => key.toLowerCase() === 'authorization' && /^Bearer\s+\S+/i.test(value))
  if (authType === 'bearer' && !authConfig.token?.trim() && !hasBearerHeader) throw new TypeError('Para Bearer token, Auth JSON debe tener la forma {"token":"TU_TOKEN"} o define Authorization en Headers JSON')
  if (authType === 'apiKey' && !authConfig.value?.trim()) throw new TypeError('Para API key, Auth JSON debe tener la forma {"value":"TU_API_KEY"} y opcionalmente "header"')
  if (authType === 'basic' && (!authConfig.username?.trim() || authConfig.password === undefined)) throw new TypeError('Para Basic, Auth JSON debe tener username y password')
  const targetProject = text(source.targetProject === undefined ? 'Mi contenido' : source.targetProject, 'source.targetProject', 200, false)
  const importMode = enumValue(source.importMode || 'post', 'source.importMode', sourceImportModes)
  const initialStatus = enumValue(source.initialStatus || 'idea', 'source.initialStatus', postStatuses)
  const validated: Record<string, unknown> = {
    name: text(source.name, 'source.name', 200, false),
    baseUrl: text(source.baseUrl, 'source.baseUrl', 4_000, false),
    method: enumValue(source.method, 'source.method', sourceMethods),
    format: enumValue(source.format, 'source.format', sourceFormats),
    recordsPath: source.recordsPath ? text(source.recordsPath, 'source.recordsPath', 300, false) : null,
    headers,
    bodyTemplate,
    authType,
    authConfig,
    targetProject,
    importMode,
    initialStatus,
    maxRecords,
  }
  const id = optionalId(source.id, 'source.id'); if (id) validated.id = id
  return validated
}

export function validateSourceDefinitionInput(value: unknown): Record<string, unknown> {
  const definition = record(value, 'sourceDefinition')
  const fieldMap = record(definition.fieldMap, 'sourceDefinition.fieldMap')
  const hashFields = definition.hashFields
  if (!Array.isArray(hashFields) || hashFields.length > 100) invalid('sourceDefinition.hashFields')
  const contentTypeMap = stringRecord(definition.contentTypeMap === undefined ? {} : definition.contentTypeMap, 'sourceDefinition.contentTypeMap', 100, 100)
  const customFieldDefaults = record(definition.customFieldDefaults === undefined ? {} : definition.customFieldDefaults, 'sourceDefinition.customFieldDefaults')
  const validated: Record<string, unknown> = {
    sourceId: validateId(definition.sourceId, 'sourceDefinition.sourceId'),
    fieldMap: {
      externalRef: text(fieldMap.externalRef, 'sourceDefinition.fieldMap.externalRef', 300, false),
      title: text(fieldMap.title, 'sourceDefinition.fieldMap.title', 300, false),
      sourceKindField: text(fieldMap.sourceKindField, 'sourceDefinition.fieldMap.sourceKindField', 300),
    },
    hashFields: hashFields.map((item, index) => text(item, `sourceDefinition.hashFields[${index}]`, 300, false)),
    contentTypeMap,
    customFieldDefaults,
  }
  const id = optionalId(definition.id, 'sourceDefinition.id'); if (id) validated.id = id
  return validated
}

export function validateEnrichedInput(value: unknown): Record<string, unknown> {
  const input = record(value, 'contentRecord')
  const enriched = record(input.enriched, 'contentRecord.enriched')
  if (JSON.stringify(enriched).length > 200_000) invalid('contentRecord.enriched')
  return { id: validateId(input.id, 'contentRecord.id'), enriched }
}

function exportColumns(value: unknown, field: string): Array<{ header: string; source: string; order: number }> {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) invalid(field)
  return value.map((item, index) => {
    const column = record(item, `${field}[${index}]`)
    const order = column.order
    if (typeof order !== 'number' || !Number.isInteger(order) || order < 0 || order > 1_000) invalid(`${field}[${index}].order`)
    return { header: text(column.header, `${field}[${index}].header`, 200, false), source: text(column.source, `${field}[${index}].source`, 300, false), order }
  })
}

export function validateContentTypeTemplateInput(value: unknown): Record<string, unknown> {
  const template = record(value, 'contentTypeTemplate')
  const fields = template.fields
  if (!Array.isArray(fields) || fields.length > 50) invalid('contentTypeTemplate.fields')
  const validatedFields = fields.map((item, index) => {
    const field = record(item, `contentTypeTemplate.fields[${index}]`)
    return { key: text(field.key, `contentTypeTemplate.fields[${index}].key`, 100, false), label: text(field.label, `contentTypeTemplate.fields[${index}].label`, 160, false), type: enumValue(field.type, `contentTypeTemplate.fields[${index}].type`, ['text', 'textarea'] as const) }
  })
  const keys = new Set(validatedFields.map(field => field.key)); if (keys.size !== validatedFields.length) invalid('contentTypeTemplate.fields')
  const validated: Record<string, unknown> = { contentType: text(template.contentType, 'contentTypeTemplate.contentType', 100, false), fields: validatedFields }
  const id = optionalId(template.id, 'contentTypeTemplate.id'); if (id) validated.id = id
  return validated
}

export function validateExportProfileInput(value: unknown): Record<string, unknown> {
  const profile = record(value, 'exportProfile')
  const validated: Record<string, unknown> = {
    name: text(profile.name, 'exportProfile.name', 200, false),
    appliesToContentType: text(profile.appliesToContentType || 'all', 'exportProfile.appliesToContentType', 100, false),
    columns: exportColumns(profile.columns, 'exportProfile.columns'),
  }
  const id = optionalId(profile.id, 'exportProfile.id'); if (id) validated.id = id
  return validated
}

export function validateWorkGroupInput(value: unknown): Record<string, unknown> {
  const group = record(value, 'workGroup')
  const validated: Record<string, unknown> = {
    name: text(group.name, 'workGroup.name', 120, false).trim(),
    description: text(group.description ?? '', 'workGroup.description', 2_000).trim(),
    space: text(group.space ?? '', 'workGroup.space', 200).trim(),
  }
  if (group.color !== undefined) {
    const color = text(group.color, 'workGroup.color', 7)
    if (color && !/^#[\da-f]{6}$/i.test(color)) invalid('workGroup.color')
    validated.color = color
  }
  const id = optionalId(group.id, 'workGroup.id')
  if (id) validated.id = id
  if (group.parentId !== undefined) {
    validated.parentId = group.parentId == null || group.parentId === '' ? null : text(group.parentId, 'workGroup.parentId', 128, false).trim()
  }
  return validated
}

export function validateWorkGroupPostIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 2_000) invalid('workGroup.postIds')
  const ids = value.map((item, index) => text(item, `workGroup.postIds[${index}]`, 128, false))
  if (new Set(ids).size !== ids.length) invalid('workGroup.postIds')
  return ids
}

export function validateOptionalPostStatus(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null || value === '') return undefined
  return enumValue(value, field, postStatuses)
}

export function validateConceptNodeInput(value: unknown): Record<string, unknown> {
  const node = record(value, 'conceptMap.node')
  const x = node.x
  const y = node.y
  if (typeof x !== 'number' || !Number.isFinite(x) || x < -1_000_000 || x > 1_000_000) invalid('conceptMap.node.x')
  if (typeof y !== 'number' || !Number.isFinite(y) || y < -1_000_000 || y > 1_000_000) invalid('conceptMap.node.y')
  const sourceId = node.sourceId === null || node.sourceId === undefined || node.sourceId === '' ? null : text(node.sourceId, 'conceptMap.node.sourceId', 128, false)
  const folderId = node.folderId === null || node.folderId === undefined || node.folderId === '' ? null : text(node.folderId, 'conceptMap.node.folderId', 128, false)
  const validated: Record<string, unknown> = {
    folderId,
    kind: enumValue(node.kind, 'conceptMap.node.kind', conceptNodeKinds),
    sourceId,
    title: text(node.title, 'conceptMap.node.title', 240, false),
    body: text(node.body, 'conceptMap.node.body', 20_000),
    x,
    y,
  }
  const id = optionalId(node.id, 'conceptMap.node.id')
  if (id) validated.id = id
  return validated
}

export function validateConceptFolderInput(value: unknown): Record<string, unknown> {
  const folder = record(value, 'conceptMap.folder')
  const parentId = folder.parentId === null || folder.parentId === undefined || folder.parentId === '' ? null : text(folder.parentId, 'conceptMap.folder.parentId', 128, false)
  const space = folder.space === null || folder.space === undefined || folder.space === '' ? null : text(folder.space, 'conceptMap.folder.space', 120, false)
  const validated: Record<string, unknown> = {
    parentId,
    space,
    name: text(folder.name, 'conceptMap.folder.name', 120, false),
  }
  const id = optionalId(folder.id, 'conceptMap.folder.id')
  if (id) {
    if (parentId === id) invalid('conceptMap.folder.parentId')
    validated.id = id
  }
  return validated
}

export function validateConceptLinkInput(value: unknown): Record<string, unknown> {
  const link = record(value, 'conceptMap.link')
  const fromNodeId = text(link.fromNodeId, 'conceptMap.link.fromNodeId', 128, false)
  const toNodeId = text(link.toNodeId, 'conceptMap.link.toNodeId', 128, false)
  if (fromNodeId === toNodeId) invalid('conceptMap.link')
  const validated: Record<string, unknown> = {
    fromNodeId,
    toNodeId,
    relation: link.relation === null || link.relation === undefined ? null : enumValue(link.relation, 'conceptMap.link.relation', conceptRelations),
  }
  const id = optionalId(link.id, 'conceptMap.link.id')
  if (id) validated.id = id
  return validated
}

export function validateId(value: unknown, field = 'id') {
  return text(value, field, 128, false)
}

export function validateProject(value: unknown, field: string) {
  return text(value, field, 200, false)
}

export function validateClipboardText(value: unknown) {
  return text(value, 'text', 200_000)
}

export function validateQuickNoteText(value: unknown) {
  return text(value, 'quickNote.text', 20_000, false)
}

/** Texto plano obligatorio; HTML opcional (transporta el manifiesto semántico). */
export interface ClipboardWriteRequest {
  text: string
  html?: string
}

export function validateClipboardWrite(args: unknown[]): ClipboardWriteRequest {
  if (args.length !== 1 && args.length !== 2) invalid('count')
  const request: ClipboardWriteRequest = { text: validateClipboardText(args[0]) }
  if (args.length === 1 || typeof args[1] !== 'string' || args[1].length === 0) return request
  return { ...request, html: text(args[1], 'html', 1_000_000) }
}

export function validateMediaMode(value: unknown) {
  return enumValue(value, 'mode', mediaModes)
}

export function validateCaptureRect(value: unknown, field = 'capture.rect') {
  const rect = record(value, field)
  const maxCoord = 1_000_000
  const maxSize = 100_000
  const x = rect.x
  const y = rect.y
  const width = rect.width
  const height = rect.height
  if (typeof x !== 'number' || !Number.isInteger(x) || Math.abs(x) > maxCoord) invalid(`${field}.x`)
  if (typeof y !== 'number' || !Number.isInteger(y) || Math.abs(y) > maxCoord) invalid(`${field}.y`)
  if (typeof width !== 'number' || !Number.isInteger(width) || width < 1 || width > maxSize) invalid(`${field}.width`)
  if (typeof height !== 'number' || !Number.isInteger(height) || height < 1 || height > maxSize) invalid(`${field}.height`)
  return { x: x as number, y: y as number, width: width as number, height: height as number }
}

export function validateCaptureOptions(value: unknown, field = 'capture.options') {
  const options = record(value, field)
  const format = enumValue(options.format, `${field}.format`, ['png', 'jpeg', 'webp'] as const)
  const quality = options.quality
  const delayMs = options.delayMs
  const hideApp = options.hideApp
  const copyToClipboard = options.copyToClipboard
  const rememberFrame = options.rememberFrame
  if (typeof quality !== 'number' || !Number.isInteger(quality) || quality < 1 || quality > 100) invalid(`${field}.quality`)
  if (typeof delayMs !== 'number' || !Number.isInteger(delayMs) || delayMs < 0 || delayMs > 10_000) invalid(`${field}.delayMs`)
  if (typeof hideApp !== 'boolean') invalid(`${field}.hideApp`)
  if (typeof copyToClipboard !== 'boolean') invalid(`${field}.copyToClipboard`)
  if (typeof rememberFrame !== 'boolean') invalid(`${field}.rememberFrame`)
  return {
    format,
    quality: quality as number,
    delayMs: delayMs as number,
    hideApp: hideApp as boolean,
    copyToClipboard: copyToClipboard as boolean,
    rememberFrame: rememberFrame as boolean,
  }
}

export function validateNoArguments(args: unknown[]) {
  if (args.length !== 0) invalid('unexpected')
}

export function validateArgumentCount(args: unknown[], expected: number) {
  if (args.length !== expected) invalid('count')
}
