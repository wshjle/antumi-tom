import { AGENT_KINDS, type AgentKind, type Conversation, type Discussion, type SquadRun, type Task } from '@antumi/protocol'
import { getLocale, t } from './i18n'
import { agentLabel } from './labels'
import { conversationState, delegationNeedsInput } from './conversation-state'
import { primaryProjectName, projectName } from './components/ProjectPicker'
import type { Preferences } from './preferences'

type GroupBy = Preferences['conversationGroup']
type SortBy = Preferences['conversationSort']
export type ConversationKinds = Preferences['conversationKinds']

export type SortContext = {
  unseen?: Readonly<Record<string, true>>
  squadRuns?: Readonly<Record<string, SquadRun>>
  pinnedOrder?: readonly string[]
}

// What the sidebar's conversation list holds: conversations, group chats and started tasks side by
// side. Each keeps its own kind, so what is done to a row goes to the right one. A task's row is
// the task (its id, title and projects) with the chat it runs in, where its activity shows.
export type ListItem =
  | { kind: 'conversation'; id: string; conversation: Conversation }
  | { kind: 'discussion'; id: string; discussion: Discussion }
  | { kind: 'task'; id: string; task: Task; conversation: Conversation }

export function conversationItem(conversation: Conversation): ListItem {
  return { kind: 'conversation', id: conversation.id, conversation }
}

export function discussionItem(discussion: Discussion): ListItem {
  return { kind: 'discussion', id: discussion.id, discussion }
}

export function taskItem(task: Task, conversation: Conversation): ListItem {
  return { kind: 'task', id: task.id, task, conversation }
}

// The chat a row's activity, unread mark and search hits come from; a group chat has none of its own.
export function itemConversation(item: ListItem): Conversation | null {
  return item.kind === 'discussion' ? null : item.conversation
}

// A task's chat is never put away by itself: the task is, once accepted or cancelled, and its row
// goes to the archived group with the conversations put away.
export function taskArchived(task: Pick<Task, 'status'>): boolean {
  return task.status === 'done' || task.status === 'abandoned'
}

function fields(item: ListItem): Pick<Conversation, 'title' | 'projectPaths' | 'createdAt' | 'updatedAt'> & { pinnedAt: number | null; archivedAt: number | null } {
  if (item.kind === 'task') {
    const { task, conversation } = item
    // Recent means the task or its chat moved, whichever was later.
    return { title: task.title, projectPaths: task.repos.map((repo) => repo.path), createdAt: task.createdAt, updatedAt: Math.max(task.updatedAt, conversation.updatedAt), pinnedAt: conversation.pinnedAt ?? null, archivedAt: taskArchived(task) ? task.updatedAt : null }
  }
  const value = item.kind === 'conversation' ? item.conversation : item.discussion
  return { title: value.title, projectPaths: value.projectPaths, createdAt: value.createdAt, updatedAt: value.updatedAt, pinnedAt: value.pinnedAt ?? null, archivedAt: value.archivedAt ?? null }
}

export const itemTitle = (item: ListItem) => fields(item).title
export const itemArchived = (item: ListItem) => fields(item).archivedAt !== null
export const itemPinned = (item: ListItem) => fields(item).pinnedAt !== null

// A group chat is going while a round is out or a member is at it; a conversation or a task, while
// its agent runs.
export function itemRunning(item: ListItem): boolean {
  if (item.kind !== 'discussion') return Boolean(item.conversation.sessionId)
  const { state, members } = item.discussion
  return state === 'running' || state === 'pausing' || members.some((member) => member.status !== 'idle')
}

function latestSquadRunState(taskId: string, squadRuns: Readonly<Record<string, SquadRun>> | undefined): SquadRun['state'] | null {
  if (!squadRuns) return null
  let latest: SquadRun | null = null
  for (const run of Object.values(squadRuns)) {
    if (run.taskId === taskId && (!latest || run.createdAt > latest.createdAt)) latest = run
  }
  return latest?.state ?? null
}

// True while the row has active work right now (distinct from an idle warm session).
export function itemActive(item: ListItem, squadRuns?: Readonly<Record<string, SquadRun>>): boolean {
  if (item.kind === 'discussion') return itemRunning(item)
  if (item.kind === 'task' && item.task.squadId && latestSquadRunState(item.task.id, squadRuns) === 'running') return true
  const state = conversationState(item.conversation)
  return state.running || delegationNeedsInput(item.conversation)
}

const KIND_SHOWN: Record<Exclude<ConversationKinds, 'all'>, ListItem['kind']> = { conversations: 'conversation', discussions: 'discussion', tasks: 'task' }

export function itemShown(item: ListItem, kinds: ConversationKinds): boolean {
  return kinds === 'all' || KIND_SHOWN[kinds] === item.kind
}

export type GroupActivity = { awaiting: number; failed: number; unseen: number; running: number }

// Unread replies stay visible even if the same conversation has started another turn.
export function groupActivity(items: readonly ListItem[], unseen: Readonly<Record<string, true>>): GroupActivity {
  const counts: GroupActivity = { awaiting: 0, failed: 0, unseen: 0, running: 0 }
  for (const item of items) {
    if (itemArchived(item)) continue
    if (item.kind === 'discussion') {
      if (item.discussion.members.some((member) => member.status === 'awaiting')) counts.awaiting++
      else if (itemRunning(item)) counts.running++
      continue
    }
    const conversation = item.conversation
    const state = conversationState(conversation)
    const awaiting = conversation.sessionId !== null && (conversation.chat?.turn === 'awaiting' || conversation.chat?.turn === 'idle' && conversation.chat.request?.async)
      || delegationNeedsInput(conversation)
    if (awaiting) counts.awaiting++
    else if (state.failed) counts.failed++
    else if (state.running) counts.running++
    if (unseen[conversation.id]) counts.unseen++
  }
  return counts
}

// Default order puts finished unread replies first, then active work, then everything else by recency.
function defaultRank(item: ListItem, context?: SortContext): 0 | 1 | 2 {
  if (itemActive(item, context?.squadRuns)) return 1
  const chat = itemConversation(item)
  if (chat && context?.unseen?.[chat.id]) return 0
  return 2
}

export function sortItems(items: readonly ListItem[], sort: SortBy, context?: SortContext): ListItem[] {
  const compare: (a: ListItem, b: ListItem) => number =
    sort === 'default' ? (a, b) => defaultRank(a, context) - defaultRank(b, context) || fields(b).updatedAt - fields(a).updatedAt
      : sort === 'recent' ? (a, b) => fields(b).updatedAt - fields(a).updatedAt
      : sort === 'created' ? (a, b) => fields(b).createdAt - fields(a).createdAt
      : (a, b) => fields(a).title.localeCompare(fields(b).title, getLocale())
  return [...items].sort(compare)
}

export function sortPinnedItems(items: readonly ListItem[], pinnedOrder: readonly string[] = []): ListItem[] {
  if (pinnedOrder.length === 0) return [...items]
  const indexOf = new Map(pinnedOrder.map((id, index) => [id, index]))
  // Newly pinned items land at the top in their natural order; dragged ones stay where placed.
  return [...items].sort((a, b) => {
    const ai = indexOf.get(a.id)
    const bi = indexOf.get(b.id)
    if (ai !== undefined && bi !== undefined) return ai - bi
    if (ai !== undefined) return 1
    if (bi !== undefined) return -1
    return 0
  })
}

export function reorderPinnedIds(ids: readonly string[], draggedId: string, targetId: string, position: 'before' | 'after'): string[] {
  if (draggedId === targetId || !ids.includes(draggedId) || !ids.includes(targetId)) return [...ids]
  const without = ids.filter((id) => id !== draggedId)
  const at = without.indexOf(targetId)
  if (at < 0) return [...ids]
  without.splice(position === 'before' ? at : at + 1, 0, draggedId)
  return without
}

function primaryProject(item: ListItem): string | undefined {
  return (item.kind === 'conversation' ? item.conversation.projectGroupPath : undefined) ?? fields(item).projectPaths[0]
}

// Projects go by name, with what has no project last.
export function groupOf(item: ListItem, by: Exclude<GroupBy, 'none'>): { label: string; rank: number } {
  switch (by) {
    case 'project': {
      const project = primaryProject(item)
      return { label: primaryProjectName(project ? [project] : []), rank: project ? 0 : 1 }
    }
    case 'agent':
      return item.kind !== 'discussion'
        ? { label: agentLabel(item.conversation.agent), rank: AGENT_KINDS.indexOf(item.conversation.agent) }
        : { label: t('DiscussionView.groupChat_910'), rank: AGENT_KINDS.length }
    case 'status':
      return itemRunning(item) ? { label: t('ConversationList.running'), rank: 0 } : { label: t('ConversationList.stopped'), rank: 1 }
  }
}

// `project`: the primary project a project's group stands for, where its ＋ starts a conversation.
// `agent`: the agent an agent's group stands for, whose mark its heading carries for its rows.
export type ItemGroup = { key: string; label: string | null; rank: number; items: ListItem[]; project?: string; agent?: AgentKind; discussions?: true }

// Project folders keep their pinned rows at the top. Other views have a pinned group.
export function arrangeItems(items: readonly ListItem[], by: GroupBy, sort: SortBy, context?: SortContext): ItemGroup[] {
  const sorted = sortItems(items, sort, context)
  const pinned = by === 'project' ? [] : sortPinnedItems(sorted.filter(itemPinned), context?.pinnedOrder)
  const rest = by === 'project' ? sorted : sorted.filter((item) => !itemPinned(item))
  const top: ItemGroup[] = pinned.length > 0 ? [{ key: 'pinned', label: t('ConversationList.pinned'), rank: -1, items: pinned }] : []
  if (by === 'none') return rest.length > 0 ? [...top, { key: 'all', label: null, rank: 0, items: rest }] : top
  const groups = new Map<string, ItemGroup>()
  for (const item of rest) {
    const { label, rank } = groupOf(item, by)
    const project = by === 'project' ? primaryProject(item) : undefined
    const key = project ? `project:${project}` : `group:${label}`
    const mark = by === 'agent' ? (item.kind !== 'discussion' ? { agent: item.conversation.agent } : { discussions: true as const }) : {}
    const group = groups.get(key) ?? { key, label, rank, items: [], ...(project ? { project } : {}), ...mark }
    group.items.push(item)
    groups.set(key, group)
  }
  if (by === 'project') {
    for (const group of groups.values()) {
      const pinned = group.items.filter(itemPinned)
      if (pinned.length === 0) continue
      group.items = [...sortPinnedItems(pinned, context?.pinnedOrder), ...group.items.filter((item) => !itemPinned(item))]
    }
  }
  return [...top, ...[...groups.values()].sort((a, b) => a.rank - b.rank || (a.label ?? '').localeCompare(b.label ?? '', getLocale()))]
}

// A group shows its first few rows, and a few more each time it is asked; the open one stays in
// sight wherever it falls.
export const GROUP_LIMIT = 6
export function shownRows<T extends { id: string }>(items: T[], selected: string | null, limit = GROUP_LIMIT): T[] {
  return items.filter((item, index) => index < limit || item.id === selected)
}

// By title or project name, ignoring case. Message text is searched by core, for conversations.
export function itemMatches(item: ListItem, query: string): boolean {
  const needle = query.toLowerCase()
  const { title, projectPaths } = fields(item)
  const project = primaryProject(item)
  return [title, ...projectPaths.map(projectName), ...(project && project !== projectPaths[0] ? [projectName(project)] : [])]
    .some((text) => text.toLowerCase().includes(needle))
}
