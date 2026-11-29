export type Platform = string
export type DistributionStatus = 'pending' | 'preparing' | 'scheduled' | 'published' | 'not_applicable' | 'failed'
export interface DistributionTarget { id: string; name: string; status: DistributionStatus; scheduledAt?: string | null; url?: string; note?: string }
export type PostStatus = 'idea' | 'draft' | 'review' | 'approved' | 'scheduled' | 'published' | 'archived'
export type ContentType = 'reel' | 'carousel' | 'story' | 'post' | 'thread'
export type IdeaStatus = 'inbox' | 'developing' | 'ready' | 'converted' | 'archived'
export type IdeaPriority = 'low' | 'normal' | 'high'
export type ConceptNodeKind = 'idea' | 'post' | 'resource'
export type ConceptRelation = 'references' | 'depends_on' | 'related' | 'develops' | 'example_of' | 'requires' | 'contradicts'

export interface Post {
  id: string
  title: string
  caption: string
  notes: string
  hashtags: string[]
  mentions: string[]
  platforms: Platform[]
  distribution?: DistributionTarget[]
  contentType: ContentType
  status: PostStatus
  scheduledAt: string | null
  durationMinutes: number
  project: string
  color: string
  media: MediaAsset[]
  ideaBlocks: IdeaBlock[]
  sourceIdeaId: string | null
  isCombined?: boolean
  combinedIdeaIds?: string[]
  /** null cuando no está en una pila; apunta a la pila de la publicación en el tablero. */
  stackId: string | null
  stackPosition: number | null
  /** Nombre opcional de la pila; null deja que la tarjeta superior la identifique. */
  stackName: string | null
  createdAt: string
  updatedAt: string
}

export interface WorkGroup {
  id: string
  name: string
  description: string
  color: string
  /** Espacio propietario; cadena vacía indica una colección general. */
  space: string
  /** Colección padre; null indica una colección de nivel superior. */
  parentId: string | null
  archivedAt: string | null
  postIds: string[]
  compressedMediaCount: number
  createdAt: string
  updatedAt: string
}

export type WorkGroupInput = Pick<WorkGroup, 'name' | 'description' | 'space'> & { id?: string; color?: string; parentId?: string | null }

export interface MediaAsset {
  id: string
  sourceId?: string
  name: string
  kind: 'image' | 'video' | 'document'
  size: number
  mode: 'copy' | 'reference'
  presentationRole?: 'representative' | 'cover' | 'slide' | 'closing' | 'other'
  sequence?: number | null
  groupName?: string
  compressed?: boolean
}

export interface PhoneExportResult {
  exported: number
  skipped: Array<{ name: string; reason: 'document' | 'missing' | 'unsupported' }>
  warnings: Array<{ name: string; reason: 'format-may-not-upload' }>
  folderName: string
}

export interface MobileImportReport {
  imported: number
  duplicates: number
  removed: number
  cleaned: number
  missingAlbums: string[]
  catalogBackupPaths: string[]
  invalid: Array<{ file: string; reason: string }>
  unknown: Array<{ file: string; postId: string; targetId: string }>
}

export interface MobileExportReport {
  batch: string
  publications: number
  destinations: number
  skipped: Array<{ postId: string; title: string; reason: string }>
  catalogPath: string
  missingAlbums: string[]
  catalogBackupPaths: string[]
}

export interface MobileCatalogStatus {
  configured: boolean
  catalogExists: boolean
  catalogPath: string | null
  referencedDestinations: number
  referencedAlbums: number
  availableAlbums: number
  missingAlbums: string[]
  incompleteAlbums: string[]
  unreferencedAlbums: string[]
  archivedCatalogs: number
  latestCatalogBackupPath: string | null
}

export interface MobileReconcileReport {
  missingAlbums: string[]
  pruned: number
  cleaned: number
  cleanupFailed: string[]
  catalogBackupPath: string | null
}

export interface MobileReconcilePreview {
  missingAlbums: string[]
  retiredDestinations: number
  foldersToDelete: string[]
  foldersToRename: Array<{ from: string; to: string }>
  renameConflicts: string[]
}

export interface MobileUsageRecord {
  eventId: string
  postId: string
  postTitle: string
  action: 'used' | 'removed' | 'folder_missing'
  reason?: string
  targetId: string
  targetName: string
  usedAt: string
  deviceId: string
}

export interface IdeaBlock {
  id: string
  title: string
  text: string
}

export interface Idea {
  id: string
  space: string
  title: string
  body: string
  tags: string[]
  media: MediaAsset[]
  status: IdeaStatus
  priority: IdeaPriority
  dueDate: string | null
  postId: string | null
  combinedPostId: string | null
  combinedPostIds: string[]
  createdAt: string
  updatedAt: string
  contentHash?: string
  sourceName?: string
}

export interface IdeaNeighbor extends Idea { similarity: number }
export interface IdeaImportRun { id: string; fileName: string; space: string; total: number; created: number; skipped: number; importedAt: string }
export interface IdeaAnalysisOptions {
  editorialPrefixes: string[]
  stripColonPrefixes: boolean
  stripBracketedText: boolean
  stripNumbers: boolean
  ignoreTitleNumbersInClusterNames: boolean
  minTokenLength: number
  genericTermThreshold: number
}
export interface IdeaClusterComparison { ideaId: string; score: number }
export interface IdeaCluster { id: string; name: string; ideaIds: string[]; memberScores?: number[]; memberComparisons?: IdeaClusterComparison[][]; threshold?: number; neighborLimit?: number; model?: string; algorithm?: string; calculatedAt?: string }
export interface IdeaAnalysisProgress { stage: 'loading-model' | 'embeddings' | 'comparing' | 'grouping' | 'saving' | 'done'; completed: number; total: number }

export type IdeaInput = Omit<Idea, 'id' | 'createdAt' | 'updatedAt' | 'postId' | 'combinedPostId' | 'combinedPostIds'> & { id?: string; postId?: string | null; combinedPostId?: string | null; combinedPostIds?: string[] }

export type PostInput = Omit<Post, 'id' | 'createdAt' | 'updatedAt' | 'media' | 'ideaBlocks' | 'sourceIdeaId' | 'stackId' | 'stackPosition' | 'stackName'> & { id?: string; media?: MediaAsset[]; ideaBlocks?: IdeaBlock[]; sourceIdeaId?: string | null; stackId?: string | null; stackPosition?: number | null; stackName?: string | null }

export interface ConceptMapNode {
  id: string
  folderId: string | null
  kind: ConceptNodeKind
  sourceId: string | null
  title: string
  body: string
  x: number
  y: number
  createdAt: string
  updatedAt: string
}

export interface ConceptMapLink {
  id: string
  fromNodeId: string
  toNodeId: string
  relation: ConceptRelation | null
  createdAt: string
}

export interface ConceptMapFolder {
  id: string
  parentId: string | null
  /** null = carpeta global; si no, nombre del espacio al que pertenece. */
  space: string | null
  name: string
  createdAt: string
  updatedAt: string
}

export type ConceptMapNodeInput = Omit<ConceptMapNode, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
export type ConceptMapLinkInput = Omit<ConceptMapLink, 'id' | 'createdAt'> & { id?: string }
export type ConceptMapFolderInput = Omit<ConceptMapFolder, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }

export interface DashboardStats { total: number; scheduled: number; drafts: number; published: number }

export type UpdateStatus = 'unavailable' | 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'installing' | 'updated' | 'error'

export interface UpdateState {
  status: UpdateStatus
  message: string
  installedVersion: string
  availableVersion: string | null
  releaseNotes: string | null
  releaseUrl: string | null
  percent: number | null
  transferred: number | null
  total: number | null
  preview?: boolean
}

export interface SystemInfo {
  version: string
  workspacePath: string
  backupsPath: string
  packaged: boolean
  platform: string
  platformVersion: string
  electronVersion: string
  chromiumVersion: string
  databaseSizeBytes: number
  statistics: {
    posts: number
    ideas: number
    mediaFiles: number
    mediaBytes: number
    workGroups: number
    sources: number
  }
}

export interface AppResourceUsage {
  cpuPercent: number
  memoryBytes: number
  processCount: number
  sampledAt: number
}

/** Comportamiento de la ventana principal y del arranque (persistido en app_preferences). */
export interface AppBehavior {
  /** Si está activado (por defecto), cerrar la ventana la oculta en la bandeja en lugar de salir. */
  closeToTray: boolean
  /** Si está activado, caballocci se registra para iniciarse con el sistema operativo. */
  autostart: boolean
}

export interface OptionalIntegration {
  id: string
  name: string
  path: string
  note: string
  iconDataUrl?: string
  customIconDataUrl?: string
}

export interface OptionalIntegrationStatus {
  integrationId: string
  state: 'running' | 'stopping' | 'stopped' | 'failed' | 'not-started'
  startedAt: number | null
  durationMs: number
  exitCode?: number | null
  instanceCount: number
  cpuPercent: number | null
  memoryBytes: number | null
  metricsAvailable: boolean
}

export interface Source {
  id: string
  name: string
  baseUrl: string
  method: 'GET' | 'POST'
  format: 'json' | 'ndjson' | 'csv'
  recordsPath: string | null
  bodyTemplate: string | null
  authType: 'none' | 'apiKey' | 'bearer' | 'basic'
  maxRecords: number
  targetProject: string
  importMode: 'post' | 'idea' | 'both'
  initialStatus: PostStatus
  createdAt: string
  updatedAt: string
  hasStoredCredentials: boolean
  hasStoredHeaders: boolean
  hasStoredAuth: boolean
}

export interface SourceDefinition {
  id: string
  sourceId: string
  fieldMap: { externalRef: string; title: string; sourceKindField: string; hashFields?: string[] }
  contentTypeMap: Record<string, string>
  customFieldDefaults: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

export interface ImportReport {
  new: number
  updated: number
  unchanged: number
  invalid: number
  total: number
}

export interface ContentRecord {
  id: string
  postId: string | null
  ideaId: string | null
  sourceId: string
  externalRef: string
  sourceKind: string
  contentHash: string
  raw: Record<string, unknown>
  normalized: Record<string, unknown>
  enriched: Record<string, unknown>
  suggestedTitle: string | null
  titleManuallyEdited: boolean
  status: 'active' | 'archived'
  createdAt: string
  updatedAt: string
  lastSeenAt: string
}

export interface EnrichmentField { key: string; label: string; type: 'text' | 'textarea' }
export interface ContentTypeTemplate { id: string; contentType: string; fields: EnrichmentField[]; createdAt: string; updatedAt: string }
export interface ExportColumn { header: string; source: string; order: number }
export interface ExportProfile { id: string; name: string; appliesToContentType: string; columns: ExportColumn[]; createdAt: string; updatedAt: string }

export type QuickNoteCaptureResult = { ok: true } | { ok: false; message: string }

export interface ElectronAPI {
  mobileSync: {
    folder(): Promise<string | null>
    chooseFolder(): Promise<string | null>
    exportCatalog(): Promise<MobileExportReport | null>
    exportSelected(postIds: string[]): Promise<MobileExportReport | null>
    importEvents(): Promise<MobileImportReport>
    history(): Promise<MobileUsageRecord[]>
    status(): Promise<MobileCatalogStatus>
    reconcile(): Promise<MobileReconcileReport>
    previewReconcile(): Promise<MobileReconcilePreview>
    readCatalog(archiveName?: string): Promise<{ path: string; text: string }>
    listCatalogBackups(): Promise<Array<{ name: string; createdAt: string; publications: number; destinations: number; batches: number }>>
    publicationState(): Promise<{
      configured: boolean
      currentPostIds: string[]
      previouslyExportedPostIds: string[]
      progressByPostId: Record<string, { destinations: number; awaitingConfirmation: number; used: number; retirementPending: number }>
    }>
    openCatalogHistory(): Promise<string>
  }
  posts: {
    list(): Promise<Post[]>
    save(post: PostInput): Promise<Post>
    remove(id: string): Promise<void>
    reassignProject(fromProject: string, toProject: string, options?: { keepStacks?: boolean }): Promise<void>
    uncombine(id: string): Promise<{ ideas: Idea[]; post: Post }>
  }
  workGroups: {
    list(): Promise<WorkGroup[]>
    save(group: WorkGroupInput): Promise<WorkGroup>
    setPosts(id: string, postIds: string[]): Promise<WorkGroup>
    setArchived(id: string, archived: boolean): Promise<WorkGroup>
    remove(id: string): Promise<void>
    compressMedia(id: string): Promise<{ compressed: number; skipped: number; releasedBytes: number }>
    restoreMedia(id: string): Promise<{ restored: number }>
    compressPostMedia(id: string): Promise<{ compressed: number; skipped: number; releasedBytes: number }>
    restorePostMedia(id: string): Promise<{ restored: number }>
  }
  catalog: {
    config(scope?: string): Promise<{ configured: boolean; endpoint: string; createdBy: string; defaultKind: 'resource' | 'resource_lite'; scope?: string }>
    saveConfig(config: { endpoint: string; createdBy: string; token?: string; defaultKind: 'resource' | 'resource_lite'; scope?: string }): Promise<{ configured: boolean; endpoint: string; createdBy: string; defaultKind: 'resource' | 'resource_lite'; scope?: string }>
    sync(postId: string, kind: 'resource' | 'resource_lite', dryRun?: boolean, publish?: boolean): Promise<{ status: number; dryRun: boolean; response: Record<string, unknown>; sync: CatalogSync }>
    syncState(postId: string): Promise<CatalogSync | null>
    postFields(postId: string): Promise<{ summary: string; content: string; useHashtags: boolean; categoryId: number | null; categorySlug: string; kind: 'resource' | 'resource_lite' }>
    savePostFields(fields: { postId: string; summary: string; content: string; useHashtags: boolean; categoryId: number | null; categorySlug?: string; kind: 'resource' | 'resource_lite' }): Promise<{ summary: string; content: string; useHashtags: boolean; categoryId: number | null; categorySlug: string; kind: 'resource' | 'resource_lite' }>
  }
  sources: {
    list(): Promise<Source[]>
    save(source: unknown): Promise<Source>
    remove(id: string): Promise<void>
    applyDestination(id: string): Promise<{ total: number; postsMoved: number; ideasMoved: number; postsCreated: number; ideasCreated: number }>
    test(source: unknown): Promise<{ ok: boolean; bytes: number; status: number; statusText: string; contentType: string; sample: string; requestDetails: string; recordCount: number; fields: string[]; suggestion: { externalRef: string; title: string; sourceKindField: string; hashFields: string[]; contentTypeMap: Record<string, string> } | null; parseWarning: string }>
  }
  sourceDefinitions: {
    list(sourceId?: string): Promise<SourceDefinition[]>
    save(definition: unknown): Promise<SourceDefinition>
  }
  imports: {
    preview(sourceId: string, definitionId: string): Promise<{ previewId: string; truncated: boolean; records: Record<string, unknown>[]; report: { summary: ImportReport } }>
    confirm(previewId: string): Promise<ImportReport>
  }
  contentRecords: {
    list(sourceId?: string): Promise<ContentRecord[]>
    byPost(postId: string): Promise<ContentRecord | null>
    saveEnriched(record: { id: string; enriched: Record<string, unknown> }): Promise<ContentRecord>
  }
  contentTypeTemplates: {
    list(): Promise<ContentTypeTemplate[]>
    save(template: { id?: string; contentType: string; fields: EnrichmentField[] }): Promise<ContentTypeTemplate>
  }
  exportProfiles: {
    list(): Promise<ExportProfile[]>
    save(profile: { id?: string; name: string; appliesToContentType: string; columns: ExportColumn[] }): Promise<ExportProfile>
  }
  exports: {
    csv(sourceId: string | null, profileId: string, deltaOnly?: boolean, project?: string, status?: PostStatus): Promise<{ filename: string; csv: string; count: number; total: number; delta: boolean }>
  }
  ideas: {
    list(): Promise<Idea[]>
    save(idea: IdeaInput): Promise<Idea>
    saveMany(ideas: IdeaInput[]): Promise<{ created: Idea[]; skipped: number; duplicates: Array<{ title: string; sourceName: string; existingId: string; existingTitle: string; existingSourceName: string }> }>
    importHistory(): Promise<IdeaImportRun[]>
    remove(id: string): Promise<void>
    convert(id: string): Promise<{ idea: Idea; post: Post }>
    combine(ids: string[]): Promise<{ ideas: Idea[]; post: Post }>
    neighbors(id: string, limit?: number, ignoredTerms?: string[], options?: IdeaAnalysisOptions): Promise<IdeaNeighbor[]>
    refreshEmbeddings(ids?: string[], ignoredTerms?: string[], options?: IdeaAnalysisOptions): Promise<{ updated: number; model: string; modelVersion: string }>
    clusters(threshold?: number, ignoredTerms?: string[], options?: IdeaAnalysisOptions, ideaIds?: string[], onProgress?: (progress: IdeaAnalysisProgress) => void): Promise<IdeaCluster[]>
    analysisPreview(ignoredTerms?: string[], options?: IdeaAnalysisOptions): Promise<{ automaticTerms: string[] }>
    clustersList(): Promise<IdeaCluster[]>
  }
  conceptMap: {
    list(): Promise<{ nodes: ConceptMapNode[]; links: ConceptMapLink[]; folders: ConceptMapFolder[] }>
    saveNode(node: ConceptMapNodeInput): Promise<ConceptMapNode>
    removeNode(id: string): Promise<void>
    saveLink(link: ConceptMapLinkInput): Promise<ConceptMapLink>
    removeLink(id: string): Promise<void>
    saveFolder(folder: ConceptMapFolderInput): Promise<ConceptMapFolder>
    removeFolder(id: string): Promise<{ parentId: string | null }>
  }
  media: { previewCsvBatch(): Promise<{ token: string; csvName: string; folderName: string; layout: 'posts-in-rows' | 'posts-in-columns'; matches: Array<{ postId: string; project: string; code: string; name: string; targetName: string; isCover: boolean; title: string; columnHeader: string; referenceText: string }>; coverCandidates: Array<{ postId: string; project: string; code: string; name: string; targetName: string; isCover: boolean; title: string; columnHeader: string; referenceText: string }>; unmatched: string[] } | null>; applyCsvBatch(token: string, confirmCovers: boolean): Promise<{ files: number; posts: number }>; cancelCsvBatch(token: string): Promise<void>; list(): Promise<MediaAsset[]>; listForPosts(targets: Array<{ id: string; project: string }>): Promise<{ library: MediaAsset[]; attached: Record<string, MediaAsset[]>; usages: Record<string, Array<{ postId: string; title: string }>> }>; copyToPost(postId: string, project: string, assetIds: string[]): Promise<MediaAsset[]>; duplicatePostAsset(postId: string, project: string, assetId: string): Promise<MediaAsset>; deletePostAsset(postId: string, project: string, assetId: string): Promise<void>; choose(mode: 'copy' | 'reference', postId?: string, project?: string): Promise<MediaAsset[]>; scanPostFolder(postId: string, project?: string): Promise<MediaAsset[]>; organizePost(postId: string, project: string, assetIds: string[], groupName: string, renameFrom?: string): Promise<void>; reveal(id: string): Promise<void>; openFolder(postId?: string, project?: string): Promise<void>; phoneExportFolder(): Promise<string | null>; exportToPhone(postId: string, options?: { chooseFolder?: boolean }): Promise<PhoneExportResult | null>; imageUrl(id: string): string }
  clipboard: { write(text: string, html?: string): Promise<void>; readHtml(): Promise<string>; readText(): Promise<string> }
  preferences: { sync(entries: Record<string, string>): Promise<Record<string, string>>; remove(key: string): Promise<void> }
  notes: { captureQuickNote(text: string): Promise<QuickNoteCaptureResult> }
  files: { readText(): Promise<{ name: string; path: string; text: string } | null> }
  system: {
    info(): Promise<SystemInfo>
    getResourceUsage(): Promise<AppResourceUsage>
    chooseOptionalIntegration(): Promise<{ path: string; iconDataUrl: string | null } | null>
    chooseOptionalIntegrationIcon(): Promise<string | null>
    launchOptionalIntegration(integrationId: string, filePath: string): Promise<void>
    revealOptionalIntegration(filePath: string): Promise<{ ok: true; missing: false } | { ok: false; missing: true }>
    stopOptionalIntegration(integrationId: string): Promise<void>
    getOptionalIntegrationStatuses(): Promise<OptionalIntegrationStatus[]>
    onOptionalIntegrationStatusChange(listener: (statuses: OptionalIntegrationStatus[]) => void): () => void
    openWorkspace(): Promise<string>
    openSpaceFolder(space: string): Promise<string>
    openBackups(): Promise<string>
    openSyncthingDownloads(): Promise<void>
    openSyncthingUi(url: string): Promise<void>
    openMobileAppDownload(): Promise<{ available: boolean }>
    createBackup(): Promise<string>
    getBehavior(): Promise<AppBehavior>
    setBehavior(behavior: Partial<AppBehavior>): Promise<AppBehavior>
  }
  updates: {
    getState(): Promise<UpdateState>
    preview(): Promise<UpdateState>
    check(): Promise<UpdateState>
    download(): Promise<UpdateState>
    install(): Promise<boolean>
    openReleaseNotes(): Promise<void>
    onStateChange(listener: (state: UpdateState) => void): () => void
  }
  lifecycle: {
    openQuickNote(): Promise<void>
    onCloseWarning(listener: () => void): () => void
    onQuickNoteCreated(listener: () => void): () => void
    onQuickNoteRequested(listener: () => void): () => void
  }
}

export interface CatalogSync { postId: string; source: string; externalId: string; kind: string; remoteId: string | null; publicUrl: string | null; action: string; error: string | null; requestUrl: string; responseStatus: number | null; responseHeaders: Record<string, string>; responseBody: string; updatedAt: string }
