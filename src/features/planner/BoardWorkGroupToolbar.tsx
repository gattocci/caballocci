import type { CSSProperties, Dispatch, SetStateAction } from 'react'
import { Archive, ChevronDown, ChevronRight, Folder, FolderPlus, FolderTree } from 'lucide-react'
import type { WorkGroup } from '../../shared/types'

type BoardWorkGroupToolbarProps = {
  boardMode: 'kanban' | 'list' | 'calendar'
  selectedWorkGroup: WorkGroup | null
  archivedCount: number
  showArchivedPosts: boolean
  setShowArchivedPosts: Dispatch<SetStateAction<boolean>>
  openGroupForm(group?: WorkGroup | null): void
  includeSubcollections: boolean
  setIncludeSubcollections(include: boolean): void
  nestedCollectionCount: number
  directPostCount: number
  subtreePostCount: number
}

export function BoardWorkGroupToolbar({ boardMode, selectedWorkGroup, archivedCount, showArchivedPosts, setShowArchivedPosts, openGroupForm, includeSubcollections, setIncludeSubcollections, nestedCollectionCount, directPostCount, subtreePostCount }: BoardWorkGroupToolbarProps) {
  const showNewCollection = boardMode !== 'kanban' && !selectedWorkGroup
  const showArchivedToggle = boardMode === 'kanban' && archivedCount > 0
  const showScopeSwitch = Boolean(selectedWorkGroup && nestedCollectionCount > 0)
  if (!showNewCollection && !showArchivedToggle && !showScopeSwitch) return null
  const scopeStyle = { '--scope-color': selectedWorkGroup?.color || undefined } as CSSProperties
  return <div className="work-group-toolbar">
    {showNewCollection && <button type="button" className="settings-button" onClick={() => openGroupForm()}><FolderPlus size={14} /> Nueva colección</button>}
    {showArchivedToggle && <button type="button" className="settings-button board-archive-toggle" aria-expanded={showArchivedPosts} onClick={() => setShowArchivedPosts(current => !current)}><Archive size={13} /> Archivadas <span>{archivedCount}</span>{showArchivedPosts ? <ChevronDown size={13} /> : <ChevronRight size={13} />}</button>}
    {showScopeSwitch && <div className="segmented board-scope-switch" role="group" aria-label={`Alcance de ${selectedWorkGroup?.name}`} style={scopeStyle}>
      <button type="button" className={includeSubcollections ? '' : 'active'} aria-pressed={!includeSubcollections} title="Mostrar solo las publicaciones asignadas a esta colección" onClick={() => setIncludeSubcollections(false)}><Folder size={12} aria-hidden="true" /> Solo esta <em>{directPostCount}</em></button>
      <button type="button" className={includeSubcollections ? 'active' : ''} aria-pressed={includeSubcollections} title={`Incluir las publicaciones de ${nestedCollectionCount} ${nestedCollectionCount === 1 ? 'subcolección' : 'subcolecciones'}`} onClick={() => setIncludeSubcollections(true)}><FolderTree size={12} aria-hidden="true" /> Con subcolecciones <em>{subtreePostCount}</em></button>
    </div>}
  </div>
}
