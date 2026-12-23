import { checkArchiveDiscussion, type Conversation, type Discussion, type Task } from '@antumi/protocol'
import { askConfirm, askConfirmWithOption } from './confirm-dialog'
import { taskArchived } from './conversation-list-items'
import { cleanAway, worktreesToOffer } from './conversation-worktrees'
import { perform, useCore } from './core-store'
import { getLocale, t } from './i18n'
import { setPreference, usePreferences } from './preferences'
import { projectName } from './project-names'
import { isListedConversation } from './search-palette'

export type ProjectState = {
  conversations: Readonly<Record<string, Conversation>>
  discussions: Readonly<Record<string, Discussion>>
  tasks: Readonly<Record<string, Task>>
}

export type ProjectItems = {
  conversations: Conversation[]
  activeConversations: Conversation[]
  discussions: Discussion[]
  activeDiscussions: Discussion[]
  tasks: Task[]
  activeTasks: Task[]
  // Investigation chats whose task holds them as both conversationId and sourceInvestigationConversationId:
  // core keeps them as standalone chats when their task is deleted, so they go right after it.
  investigationConversations: Conversation[]
  archivedCount: number
  running: boolean
}

export type ProjectArchiveStatus = {
  show: boolean
  busy: boolean
  conversations: Conversation[]
  discussions: Discussion[]
  activeTasks: Task[]
}

export function conversationProject(conversation: Pick<Conversation, 'projectGroupPath' | 'projectPaths'>): string | undefined {
  return conversation.projectGroupPath ?? conversation.projectPaths[0]
}

export function projectItems(projectPath: string, state: ProjectState): ProjectItems {
  const conversations = Object.values(state.conversations).filter(
    (conversation) => isListedConversation(conversation) && conversationProject(conversation) === projectPath
  )
  const activeConversations = conversations.filter((conversation) => conversation.archivedAt == null && !conversation.channel)
  const discussions = Object.values(state.discussions).filter((discussion) => discussion.projectPaths[0] === projectPath)
  const activeDiscussions = discussions.filter((discussion) => discussion.archivedAt === null)
  const tasks = Object.values(state.tasks).filter((task) => task.repos[0]?.path === projectPath)
  const activeTasks = tasks.filter((task) => !taskArchived(task))
  const seen = new Set(conversations.map((conversation) => conversation.id))
  const investigationConversations: Conversation[] = []
  for (const task of tasks) {
    const id = task.conversationId
    if (!id || id !== task.sourceInvestigationConversationId || seen.has(id)) continue
    const conversation = state.conversations[id]
    if (!conversation || conversationProject(conversation) !== projectPath) continue
    seen.add(id)
    investigationConversations.push(conversation)
  }
  const archivedCount =
    conversations.filter((conversation) => conversation.archivedAt != null).length
    + discussions.filter((discussion) => discussion.archivedAt !== null).length
    + tasks.filter(taskArchived).length
  const running =
    [...conversations, ...investigationConversations].some((conversation) => conversation.sessionId !== null)
    || discussions.some((discussion) => discussion.state === 'running' || discussion.state === 'pausing' || discussion.members.some((member) => member.status !== 'idle'))
    || tasks.some((task) => task.status === 'running')
  return { conversations, activeConversations, discussions, activeDiscussions, tasks, activeTasks, investigationConversations, archivedCount, running }
}

export function projectArchiveStatus(
  projectPath: string,
  state: ProjectState,
  support: { conversations: boolean; discussions: boolean }
): ProjectArchiveStatus {
  const items = projectItems(projectPath, state)
  const conversations = support.conversations ? items.activeConversations : []
  const discussions = support.discussions ? items.activeDiscussions : []
  const show = conversations.length > 0 || discussions.length > 0
  const busy =
    conversations.some((conversation) => conversation.chat?.turn === 'running' || conversation.chat?.turn === 'awaiting')
    || discussions.some((discussion) => checkArchiveDiscussion(discussion) !== null)
  return { show, busy, conversations, discussions, activeTasks: items.activeTasks }
}

export function formatProjectItemCounts(counts: { conversations: number; discussions: number; tasks: number }): string {
  const parts: string[] = []
  if (counts.conversations > 0) parts.push(t('ProjectActions.countConversations', { count: counts.conversations }))
  if (counts.discussions > 0) parts.push(t('ProjectActions.countDiscussions', { count: counts.discussions }))
  if (counts.tasks > 0) parts.push(t('ProjectActions.countTasks', { count: counts.tasks }))
  return parts.join(getLocale() === 'en' ? ', ' : '、')
}

function clearProjectFold(projectPath: string): void {
  const folded = usePreferences.getState().foldedConversationGroups
  const target = `project:project:${projectPath}`
  if (!folded.includes(target)) return
  setPreference('foldedConversationGroups', folded.filter((entry) => entry !== target))
}

function worktreeOptionLabel(count: number): string {
  return count === 1 ? t('ConversationActions.alsoCleanItsWorktree') : t('ConversationActions.alsoCleanTheirWorktrees', { count })
}

async function delegatesCount(ids: readonly string[]): Promise<number> {
  const rpc = useCore.getState().rpc
  if (ids.length === 0 || !rpc?.features.includes('agent-profiles')) return 0
  const all = await rpc.call('conversations.list', { includeTasks: true, includeDelegates: true }).catch(() => [])
  const parents = new Set(ids)
  return all.filter((each) => each.parentConversationId != null && parents.has(each.parentConversationId)).length
}

export function buildArchiveProjectMessage(projectPath: string, status: Pick<ProjectArchiveStatus, 'conversations' | 'discussions' | 'activeTasks'>): string {
  const summary = formatProjectItemCounts({ conversations: status.conversations.length, discussions: status.discussions.length, tasks: 0 })
  const parts = [
    t('ProjectActions.archiveConfirmTitle', { name: projectName(projectPath), summary }),
    t('ProjectActions.archiveConfirmBody')
  ]
  if (status.activeTasks.length > 0) {
    parts.push(t('ProjectActions.archiveActiveTasksNote', { count: status.activeTasks.length }))
  }
  return parts.join('\n\n')
}

export function buildDeleteProjectMessage(projectPath: string, items: ProjectItems, delegates: number): string {
  const totalConversations = items.conversations.length + items.investigationConversations.length
  const summary = formatProjectItemCounts({ conversations: totalConversations, discussions: items.discussions.length, tasks: items.tasks.length })
  const details: string[] = []
  if (summary) {
    details.push(t('ProjectActions.deleteConfirmBody', { summary }))
    if (items.archivedCount > 0) details.push(t('ProjectActions.deleteIncludesArchived', { count: items.archivedCount }))
  } else {
    details.push(t('ProjectActions.deleteEmptyConfirmBody'))
  }
  if (items.running) details.push(t('ProjectActions.deleteStopsRunning'))
  if (delegates > 0) details.push(t('ConversationActions.alsoDeletesItsDelegates', { count: delegates }))
  details.push(t('ProjectActions.deleteKeepsLocalFiles'))
  return `${t('ProjectActions.deleteConfirmTitle', { name: projectName(projectPath) })}\n\n${details.join('\n\n')}`
}

export async function archiveProject(projectPath: string): Promise<boolean> {
  const state = useCore.getState()
  const features = state.rpc?.features ?? []
  const status = projectArchiveStatus(projectPath, state, {
    conversations: features.includes('conversation-archive'),
    discussions: features.includes('discussion-archive')
  })
  if (!status.show || status.busy) return false
  const conversationIds = status.conversations.map((conversation) => conversation.id)
  const worktrees = await worktreesToOffer(...conversationIds)
  const message = buildArchiveProjectMessage(projectPath, status)
  let clean = false
  if (worktrees.length > 0) {
    const answer = await askConfirmWithOption({ message, confirm: t('ConversationActions.archive'), option: { label: worktreeOptionLabel(worktrees.length), checked: true } })
    if (!answer) return false
    clean = answer.option
  } else if (!await askConfirm({ message, confirm: t('ConversationActions.archive') })) {
    return false
  }
  const archivedConversations: string[] = []
  let completed = true
  for (const id of conversationIds) {
    if ((await perform((rpc) => rpc.call('conversations.setArchived', { id, archived: true }))) === null) {
      completed = false
      break
    }
    archivedConversations.push(id)
  }
  if (completed) {
    for (const discussion of status.discussions) {
      if ((await perform((rpc) => rpc.call('discussions.setArchived', { id: discussion.id, archived: true }))) === null) {
        completed = false
        break
      }
    }
  }
  if (clean && archivedConversations.length > 0) {
    const targets = archivedConversations.length === conversationIds.length ? worktrees : await worktreesToOffer(...archivedConversations)
    if (targets.length > 0) await cleanAway(targets)
  }
  if (completed && status.activeTasks.length === 0) {
    await perform((rpc) => rpc.call('projects.forget', { path: projectPath }))
    clearProjectFold(projectPath)
  }
  return completed
}

export async function deleteProject(projectPath: string): Promise<boolean> {
  const state = useCore.getState()
  const items = projectItems(projectPath, state)
  const conversationIds = [
    ...items.conversations.map((conversation) => conversation.id),
    ...items.investigationConversations.map((conversation) => conversation.id)
  ]
  const [worktrees, delegates] = await Promise.all([
    worktreesToOffer(...conversationIds),
    delegatesCount(conversationIds)
  ])
  const message = buildDeleteProjectMessage(projectPath, items, delegates)
  let clean = false
  if (worktrees.length > 0) {
    const answer = await askConfirmWithOption({ message, confirm: t('ConversationList.deleteProject'), danger: true, option: { label: worktreeOptionLabel(worktrees.length), checked: true } })
    if (!answer) return false
    clean = answer.option
  } else if (!await askConfirm({ message, confirm: t('ConversationList.deleteProject'), danger: true })) {
    return false
  }
  let completed = true
  // Tasks first: a source investigation chat cannot be deleted while its task still holds it.
  for (const task of items.tasks) {
    if ((await perform((rpc) => rpc.call('tasks.delete', { id: task.id }))) === null) {
      completed = false
      break
    }
  }
  if (completed) {
    for (const discussion of items.discussions) {
      if ((await perform((rpc) => rpc.call('discussions.delete', { id: discussion.id }))) === null) {
        completed = false
        break
      }
    }
  }
  const deletedConversations: string[] = []
  if (completed) {
    for (const id of conversationIds) {
      if ((await perform((rpc) => rpc.call('conversations.delete', { id }))) === null) {
        completed = false
        break
      }
      deletedConversations.push(id)
    }
  }
  if (clean && deletedConversations.length > 0) {
    const targets = deletedConversations.length === conversationIds.length ? worktrees : await worktreesToOffer(...deletedConversations)
    if (targets.length > 0) await cleanAway(targets)
  }
  if (completed) {
    await perform((rpc) => rpc.call('projects.forget', { path: projectPath }))
    clearProjectFold(projectPath)
  }
  return completed
}
