import { useMemo } from 'react'
import { stages } from '../../shared/constants'
import type { Post, WorkGroup } from '../../shared/types'
import type { BoardListSort } from './BoardListView'

type BoardListOptions = {
  posts: Post[]
  workGroups: WorkGroup[]
  status: string
  format: string
  group: string
  from: string
  to: string
  sort: BoardListSort
  direction: 'asc' | 'desc'
  page: number
  includeArchived?: boolean
  pageSize?: number
}

function sortValue(post: Post, sort: BoardListSort, workGroups: WorkGroup[]): string | number {
  if (sort === 'title') return post.title
  if (sort === 'status') return [...stages, 'archived' as Post['status']].indexOf(post.status)
  if (sort === 'format') return post.contentType
  if (sort === 'collection') return workGroups.filter(group => group.postIds.includes(post.id)).map(group => group.name).join(', ')
  if (sort === 'destination') return post.distribution?.length
    ? post.distribution.map(target => target.name).join(', ')
    : post.platforms.join(', ')
  if (sort === 'created') return post.createdAt
  if (sort === 'updated') return post.updatedAt
  if (sort === 'color') return post.color || ''
  if (sort === 'media') return post.media.length
  if (sort === 'destinations') return post.distribution?.length || post.platforms.length
  return post.scheduledAt || '9999'
}

function compareValues(left: string | number, right: string | number) {
  if (typeof left === 'number' && typeof right === 'number') return left - right
  return String(left).localeCompare(String(right), 'es', { numeric: true, sensitivity: 'base' })
}

export function useBoardList({ posts, workGroups, status, format, group, from, to, sort, direction, page, includeArchived = false, pageSize = 75 }: BoardListOptions) {
  // Las archivadas quedan fuera salvo que se pidan explícitamente o que el
  // filtro de etapa sea justamente "Archivado". Así la lista no se llena de
  // filas históricas como pasaba con el tablero kanban.
  const showArchived = includeArchived || status === 'archived'
  const listPosts = useMemo(() => posts.filter(post =>
    (showArchived || post.status !== 'archived') &&
    (!status || post.status === status) &&
    (!format || post.contentType === format) &&
    (!group || workGroups.some(item => item.id === group && item.postIds.includes(post.id))) &&
    (!from || Boolean(post.scheduledAt && post.scheduledAt.slice(0, 10) >= from)) &&
    (!to || Boolean(post.scheduledAt && post.scheduledAt.slice(0, 10) <= to)),
  ).sort((a, b) => {
    const left = sortValue(a, sort, workGroups)
    const right = sortValue(b, sort, workGroups)
    const compared = compareValues(left, right)
    // Desempate estable por título, con orden natural y sin distinguir acentos.
    const tie = a.title.localeCompare(b.title, 'es', { numeric: true, sensitivity: 'base' })
    return (compared || tie) * (direction === 'asc' ? 1 : -1)
  }), [posts, status, format, group, from, to, sort, direction, workGroups, showArchived])

  const pageCount = Math.max(1, Math.ceil(listPosts.length / pageSize))
  // Si `page` queda fuera de rango (p. ej. una búsqueda reduce los
  // resultados), servimos la última página válida en lugar de una tabla vacía.
  const safePage = Math.min(Math.max(0, page), pageCount - 1)
  return {
    listPosts,
    listPageCount: pageCount,
    visibleListPosts: listPosts.slice(safePage * pageSize, (safePage + 1) * pageSize),
  }
}
