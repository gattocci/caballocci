import { useMemo } from 'react'
import { stages } from '../../shared/constants'
import { isDefaultPostColor } from '../../shared/postColors'
import type { Post, WorkGroup } from '../../shared/types'
import type { MobilePublicationState } from './BoardCardDecorations'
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
  color?: string
  platform?: string
  hashtag?: string
  mobileState?: string
  scheduledScope?: string
  createdFrom?: string
  createdTo?: string
  updatedFrom?: string
  updatedTo?: string
  matchMode?: 'all' | 'any'
  mobilePublicationState?: MobilePublicationState | null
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

function inDateRange(value: string | null | undefined, from: string, to: string) {
  if (!from && !to) return true
  if (!value) return false
  const date = value.slice(0, 10)
  return (!from || date >= from) && (!to || date <= to)
}

function scheduledScopeMatch(post: Post, scope: string) {
  if (!scope) return true
  if (scope === 'none') return !post.scheduledAt
  if (!post.scheduledAt) return false
  if (scope === 'scheduled') return true

  const scheduled = new Date(post.scheduledAt)
  if (Number.isNaN(scheduled.getTime())) return false
  const now = new Date()

  if (scope === 'overdue') {
    return scheduled.getTime() < now.getTime() && post.status !== 'published' && post.status !== 'archived'
  }
  if (scope === 'today') {
    const start = new Date(now); start.setHours(0, 0, 0, 0)
    const end = new Date(start); end.setDate(end.getDate() + 1)
    return scheduled >= start && scheduled < end
  }
  if (scope === 'week') {
    const start = new Date(now); start.setHours(0, 0, 0, 0)
    const end = new Date(start); end.setDate(end.getDate() + 7); end.setHours(23, 59, 59, 999)
    return scheduled >= start && scheduled <= end
  }
  if (scope === 'month') {
    const start = new Date(now); start.setHours(0, 0, 0, 0)
    const end = new Date(start); end.setMonth(end.getMonth() + 1); end.setHours(23, 59, 59, 999)
    return scheduled >= start && scheduled <= end
  }
  return true
}

function platformMatch(post: Post, platform: string) {
  if (!platform) return true
  if (post.platforms.includes(platform)) return true
  return (post.distribution ?? []).some(target => target.id === platform || target.name === platform)
}

function hashtagMatch(post: Post, hashtag: string) {
  if (!hashtag) return true
  const needle = hashtag.trim().replace(/^#/, '').toLocaleLowerCase()
  return post.hashtags.some(tag => tag.trim().replace(/^#/, '').toLocaleLowerCase() === needle)
}

function mobileStateMatch(post: Post, filter: string, state: MobilePublicationState | null | undefined) {
  if (!filter) return true
  const current = Boolean(state?.currentPostIds.includes(post.id))
  const previous = !current && Boolean(state?.previouslyExportedPostIds.includes(post.id))
  const progress = state?.progressByPostId[post.id]

  if (filter === 'current') return current
  if (filter === 'previous') return previous
  if (filter === 'never') return Boolean(state?.configured) && !current && !previous
  if (filter === 'awaiting') return current && Boolean(progress?.awaitingConfirmation)
  if (filter === 'retirement-pending') return current && Boolean(progress?.retirementPending)
  return true
}

export function useBoardList({
  posts,
  workGroups,
  status,
  format,
  group,
  from,
  to,
  sort,
  direction,
  page,
  includeArchived = false,
  pageSize = 75,
  color = '',
  platform = '',
  hashtag = '',
  mobileState = '',
  scheduledScope = '',
  createdFrom = '',
  createdTo = '',
  updatedFrom = '',
  updatedTo = '',
  matchMode = 'all',
  mobilePublicationState = null,
}: BoardListOptions) {
  // Las archivadas quedan fuera salvo que se pidan explícitamente o que el
  // filtro de etapa sea justamente "Archivado". Así la lista no se llena de
  // filas históricas como pasaba con el tablero kanban.
  const showArchived = includeArchived || status === 'archived'
  const listPosts = useMemo(() => posts.filter(post => {
    if (!showArchived && post.status === 'archived') return false
    if (status && post.status !== status) return false
    if (format && post.contentType !== format) return false
    if (group && !workGroups.some(item => item.id === group && item.postIds.includes(post.id))) return false
    if (from && !(post.scheduledAt && post.scheduledAt.slice(0, 10) >= from)) return false
    if (to && !(post.scheduledAt && post.scheduledAt.slice(0, 10) <= to)) return false

    const advancedChecks: Array<() => boolean> = []
    if (color) {
      advancedChecks.push(() => color === 'default'
        ? isDefaultPostColor(post.color)
        : color === 'custom'
          ? !isDefaultPostColor(post.color)
          : post.color === color)
    }
    if (platform) advancedChecks.push(() => platformMatch(post, platform))
    if (hashtag) advancedChecks.push(() => hashtagMatch(post, hashtag))
    if (mobileState) advancedChecks.push(() => mobileStateMatch(post, mobileState, mobilePublicationState))
    if (scheduledScope) advancedChecks.push(() => scheduledScopeMatch(post, scheduledScope))
    if (createdFrom || createdTo) advancedChecks.push(() => inDateRange(post.createdAt, createdFrom, createdTo))
    if (updatedFrom || updatedTo) advancedChecks.push(() => inDateRange(post.updatedAt, updatedFrom, updatedTo))

    return !advancedChecks.length || (matchMode === 'any' ? advancedChecks.some(check => check()) : advancedChecks.every(check => check()))
  }).sort((a, b) => {
    const left = sortValue(a, sort, workGroups)
    const right = sortValue(b, sort, workGroups)
    const compared = compareValues(left, right)
    // Desempate estable por título, con orden natural y sin distinguir acentos.
    const tie = a.title.localeCompare(b.title, 'es', { numeric: true, sensitivity: 'base' })
    return (compared || tie) * (direction === 'asc' ? 1 : -1)
  }), [posts, status, format, group, from, to, sort, direction, workGroups, showArchived, color, platform, hashtag, mobileState, scheduledScope, createdFrom, createdTo, updatedFrom, updatedTo, matchMode, mobilePublicationState])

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
