import { SourceUpdatesPanel, SourceCommentBadge } from './SourceUpdatesPanel'
import { PullRequestChip } from './PullRequestChip'
import { livePullRequests, usePullRequests } from '../pull-requests'
import { localized, t, tr } from '../i18n'
import { useCallback, useEffect, useRef, useState, type DragEvent, type MouseEvent } from 'react'
import { sourceLabel, type Conversation, type ConversationSearchHit, type Discussion, type Task } from '@antumi/protocol'
import { openBeside, selectConversation, selectDiscussion, selectTask, useConversationArchiveSupported, useConversationPinSupported, useCore, useDiscussionArchiveSupported, useDiscussionsSupported, useSplitPanes, useTaskRowsSupported } from '../core-store'
import { arrangeItems, conversationItem, discussionItem, GROUP_LIMIT, itemArchived, itemConversation, itemMatches, itemPinned, itemShown, itemTitle, reorderPinnedIds, shownRows, sortItems, taskItem, type ItemGroup, type ListItem } from '../conversation-list-items'
import { isListedConversation } from '../search-palette'
import { requestChatFind } from '../chat-find-requests'
import { attentionSummaryMode } from '../attention-summaries'
import { saveTaskText } from '../unsaved-edits'
import { STATUS_LABEL } from '../labels'
import { StatusIcon } from './StatusIcon'
import { TaskContextMenu } from './TaskActions'
import { discussionProgress, renameDiscussion, setDiscussionPinned } from '../discussions'
import { DiscussionContextMenu, DiscussionMark, DiscussionMarks } from './DiscussionActions'
import { canSplit } from '../conversation-split'
import { draggedPinnedItem, endConversationDrag, PINNED_DRAG_TYPE, startConversationDrag } from '../conversation-drag'
import { hasPrimaryModifier } from '../shortcut-keys'
import { conversationGlyph, conversationState, timeAgo } from '../conversation-state'
import { agentLabel } from '../labels'
import { CONVERSATION_DENSITIES, CONVERSATION_GROUPS, CONVERSATION_KINDS, CONVERSATION_SORTS, MAX_PROJECT_NAME, setPreference, usePreferences, type Preferences } from '../preferences'
import { beginHandoff, ConversationContextMenu, newConversation, newConversationInProject, pinConversation, renameConversation } from './ConversationActions'
import { ConversationMark } from './ConversationStatus'
import { ConversationGroupActivity } from './ConversationGroupActivity'
import { ConversationPeek, DiscussionPeek, useConversationPeek } from './ConversationPeek'
import { Spinner } from './Spinner'
import { conversationActivity, latestSquadRun } from '../work-activity'
import { ContextMenu, MenuCheckboxItem, MenuItem, menuPoint, MenuRadioItem, MenuSubmenu, type MenuPoint } from './ContextMenu'
import { AgentIcon, ArchiveIcon, BoardIcon, ChatIcon, ChevronDownIcon, CloseIcon, FolderIcon, GroupChatIcon, PencilIcon, PinIcon, PlusIcon, SlidersIcon, TrashIcon } from './icons'
import { ProjectIcon } from './ProjectIcon'
import { projectName, projectNames } from './ProjectPicker'
import { SidebarSearchField, SidebarSearchToggle } from './SidebarSearch'
import { TitleEditor } from './TitleEditor'
import { renameProject } from '../project-names'
import { archiveProject, deleteProject, projectArchiveStatus } from '../project-actions'
import { ContextUsage } from './ContextUsage'

type GroupBy = Preferences['conversationGroup']
type SortBy = Preferences['conversationSort']
type Density = Preferences['conversationDensity']
type Kinds = Preferences['conversationKinds']

const GROUP_LABEL: Record<GroupBy, string> = localized(() => ({ none: t('ConversationList.noGrouping'), project: t('ChatMentionMenu.project'), agent: t('ConversationList.agent'), status: t('ConversationList.runStatus') }))
const SORT_LABEL: Record<SortBy, string> = localized(() => ({ default: t('ConversationList.defaultSort'), recent: t('ConversationList.recentActivity'), created: t('ConversationList.created'), title: t('ConversationList.title') }))
const DENSITY_LABEL: Record<Density, string> = localized(() => ({ comfortable: t('ConversationList.comfortable'), compact: t('ConversationList.compact') }))
const KINDS_LABEL: Record<Kinds, string> = localized(() => ({ all: t('ConversationList.kindsAll'), conversations: t('ConversationList.kindsConversations'), discussions: t('ConversationList.kindsDiscussions'), tasks: t('ConversationList.kindsTasks') }))

// Project folders, pins, agent marks and the group chat mark head their groups; status groups keep a chevron.
function groupMark(group: ItemGroup, by: GroupBy) {
  if (group.key === 'pinned') return <PinIcon />
  if (group.agent) return <AgentIcon agent={group.agent} />
  if (group.discussions) return <GroupChatIcon />
  if (by === 'project') return group.project ? <ProjectIcon path={group.project} /> : <FolderIcon />
  return null
}

const SEARCH_DELAY_MS = 200

// Hits by conversation id, kept with the query they answer so a slow reply for an older
// query cannot label rows for a newer one.
type MessageHits = { query: string; hits: Map<string, ConversationSearchHit> }

// Asks core once typing pauses. An older core without the method answers with no hits,
// which leaves title and project matches.
function useMessageHits(query: string, includeTasks: boolean): MessageHits {
  const rpc = useCore((s) => s.rpc)
  const [hits, setHits] = useState<MessageHits>({ query: '', hits: new Map() })
  useEffect(() => {
    if (!query) return
    if (!rpc) {
      setHits({ query, hits: new Map() })
      return
    }
    let current = true
    const timer = setTimeout(() => {
      void rpc.call('conversations.search', { query: query.slice(0, 200), ...(includeTasks ? { includeTasks } : {}) })
        .catch(() => [])
        .then((found) => {
          if (current) setHits({ query, hits: new Map(found.map((hit) => [hit.conversationId, hit])) })
        })
    }, SEARCH_DELAY_MS)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [rpc, query, includeTasks])
  return hits
}

function Highlighted({ text, query }: { text: string; query: string }) {
  const at = text.toLowerCase().indexOf(query.toLowerCase())
  if (at < 0) return <>{text}</>
  return <>{text.slice(0, at)}<mark>{text.slice(at, at + query.length)}</mark>{text.slice(at + query.length)}</>
}

// Under a project's heading, the primary project goes without saying: only the others it reaches.
export function metaProjects(paths: readonly string[], underProject: boolean): string | null {
  if (!underProject) return projectNames(paths)
  const others = paths.slice(1)
  return others.length > 0 ? `+${others.map(projectName).join('、')}` : null
}

// A saved agent's name stays beside the topic, including when a source mark leads the row.
function ConversationIdentity({ profile }: { profile: Conversation['profile'] }) {
  if (!profile) return null
  return <span className="conversation-identity" title={profile.name} aria-label={`${t('ConversationPeek.agent')}: ${profile.name}`}>
    <span className="conversation-identity-name">{profile.name}</span>
  </span>
}

// The agent by its mark, which reads faster than its name and leaves room for the project; the name
// is its label and tooltip.
// Its agent and projects, then how it stands: while its agent works, what it is on; while it waits
// on the user, what it asked. `heading` is what the group it is listed under is named after, which
// the row leaves out.
function ConversationMeta({ conversation, heading = 'none' }: { conversation: Conversation; heading?: GroupBy }) {
  const agent = agentLabel(conversation.agent)
  const activity = conversationActivity(conversation, conversation.agent)
  const state = activity?.detail ?? conversationState(conversation).label
  const paths = conversation.projectGroupPath ? [conversation.projectGroupPath, ...conversation.projectPaths.slice(1)] : conversation.projectPaths
  const projects = metaProjects(paths, heading === 'project')
  return (
    <>
      {conversation.source && <><span className="conversation-source-info" title={sourceLabel(conversation.source)}>{sourceLabel(conversation.source)}</span><span aria-hidden="true">·</span></>}
      {conversation.autoInvestigationId && <span className="conversation-auto-label">{t('AutoInvestigation.automatic')}</span>}
      {/* The source or a saved agent's avatar can take the main icon's place. */}
      {heading !== 'agent' && (conversation.profile || conversation.source) && <span className="conversation-agent" role="img" aria-label={agent} title={agent}><AgentIcon agent={conversation.agent} /></span>}
      {projects !== null && <><span className="conversation-projects">{projects}</span>{' · '}</>}
      <span className="conversation-live" data-state={activity?.state}>{state}</span>
    </>
  )
}

// A task's row carries the board's icon, as the sidebar's 任务 entry has it, in the same status ring
// as a conversation's mark; the task's own status is the pill in the meta line.
function TaskMark({ task, conversation }: { task: Task; conversation: Conversation }) {
  const unseen = useCore((s) => Boolean(s.unseen[conversation.id]))
  const glyph = conversationGlyph(conversation, unseen)
  const state = conversationState(conversation)
  const label = glyph === 'unseen' ? t('ConversationStatus.newActivity') : state.label
  return (
    <span className="agent-status-mark task-mark" data-glyph={glyph} role="img" aria-label={`${t('sidebar.tasks')} · ${STATUS_LABEL[task.status]} · ${label}`} title={`${STATUS_LABEL[task.status]} · ${state.detail ?? label}`}>
      <BoardIcon />
      {glyph !== 'idle' && <span className="agent-status-ring" aria-hidden="true" />}
    </span>
  )
}

// As a conversation's, with the task's status between the projects and how its chat stands.
function TaskMeta({ task, conversation, heading = 'none' }: { task: Task; conversation: Conversation; heading?: GroupBy }) {
  const agent = agentLabel(conversation.agent)
  const activity = conversationActivity(conversation, conversation.agent)
  const state = activity?.detail ?? conversationState(conversation).label
  const projects = metaProjects(task.repos.map((repo) => repo.path), heading === 'project')
  const pullRequest = livePullRequests(usePullRequests(task.id))[0]
  return (
    <>
      {heading !== 'agent' && <span className="conversation-agent" role="img" aria-label={agent} title={agent}><AgentIcon agent={conversation.agent} /></span>}
      {projects !== null && <>{projects}{' · '}</>}
      <span className="status-pill conversation-task-status" data-status={task.status}>{STATUS_LABEL[task.status]}</span>{' · '}
      {pullRequest && <><PullRequestChip link={pullRequest} />{' · '}</>}
      <span className="conversation-live" data-state={activity?.state}>{state}</span>
    </>
  )
}

// Its members' marks and where it stands; that it is a group chat, its status mark says.
function DiscussionMeta({ discussion, heading = 'none' }: { discussion: Discussion; heading?: GroupBy }) {
  const projects = metaProjects(discussion.projectPaths, heading === 'project')
  return (
    <>
      <DiscussionMarks discussion={discussion} />
      {projects !== null && <>{projects}{' · '}</>}
      <span className="conversation-live">{discussionProgress(discussion)}</span>
    </>
  )
}

function ProjectRowStatus({ item, now }: { item: ListItem; now: number }) {
  const run = useCore((s) => item.kind === 'task' && item.task.squadId ? latestSquadRun(item.task.id, s.squadRuns) : null)
  const chat = itemConversation(item)
  let endedAt = chat?.workEndedAt
  let running = false
  let label: string | null = null
  if (item.kind === 'discussion') {
    const { discussion } = item
    running = discussion.state === 'running' || discussion.state === 'pausing' || discussion.members.some((m) => m.status === 'working')
    if (discussion.members.some((m) => m.status === 'awaiting')) label = t('conversationState.awaitingApproval')
    else if (!running && discussion.state === 'paused') label = t('SquadWorkPanel.paused')
    endedAt = discussion.workEndedAt
  } else if (chat) {
    const state = conversationState(chat)
    running = state.running || run?.state === 'running'
    if (conversationGlyph(chat, false) === 'awaiting' || state.failed || (chat.chat?.turn === 'idle' && chat.chat.request?.async)) label = state.label
    else if (run?.state === 'paused') label = t('SquadWorkPanel.paused')
    else if (run?.state === 'review') endedAt = Math.max(run.updatedAt, endedAt ?? 0)
  }
  if (label) return <span className="project-row-status">{label}</span>
  if (running) return <Spinner label={t('ConversationList.running')} />
  return endedAt == null ? null : <time className="project-row-status" dateTime={new Date(endedAt).toISOString()}>{timeAgo(endedAt, now)}</time>
}

// The time, a minute at a time, for how long ago each row last changed.
function useMinute(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  return now
}

// kinds: what the list can be kept to, beyond all; the submenu goes when there is only one kind.
function ViewMenu({ at, trigger, archived, kinds, onClose }: { at: MenuPoint; trigger: HTMLElement | null; archived: number; kinds: readonly Kinds[]; onClose: () => void }) {
  const shownKinds = usePreferences((p) => p.conversationKinds)
  const groupBy = usePreferences((p) => p.conversationGroup)
  const sortBy = usePreferences((p) => p.conversationSort)
  const showArchived = usePreferences((p) => p.showArchivedConversations)
  const density = usePreferences((p) => p.conversationDensity)
  const [open, setOpen] = useState<'kinds' | 'group' | 'sort' | 'density' | null>(null)
  const closeSubmenu = () => setOpen(null)
  return (
    <ContextMenu at={at} align="end" trigger={trigger} label={t('ConversationList.groupAndSortConversations')} onClose={onClose}>
      {kinds.length > 2 && (
        <MenuSubmenu label={t('ConversationList.show')} value={KINDS_LABEL[shownKinds]} open={open === 'kinds'} onOpen={() => setOpen('kinds')} onClose={closeSubmenu}>
          {kinds.map((value) => (
            <MenuRadioItem
              key={value}
              label={KINDS_LABEL[value]}
              checked={value === shownKinds}
              onSelect={() => {
                setPreference('conversationKinds', value)
                onClose()
              }}
            />
          ))}
        </MenuSubmenu>
      )}
      <MenuSubmenu label={t('ConversationList.groupBy')} value={GROUP_LABEL[groupBy]} open={open === 'group'} onOpen={() => setOpen('group')} onClose={closeSubmenu}>
        {CONVERSATION_GROUPS.map((value) => (
          <MenuRadioItem
            key={value}
            label={GROUP_LABEL[value]}
            checked={value === groupBy}
            onSelect={() => {
              setPreference('conversationGroup', value)
              onClose()
            }}
          />
        ))}
      </MenuSubmenu>
      <MenuSubmenu label={t('ConversationList.sortBy')} value={SORT_LABEL[sortBy]} open={open === 'sort'} onOpen={() => setOpen('sort')} onClose={closeSubmenu}>
        {CONVERSATION_SORTS.map((value) => (
          <MenuRadioItem
            key={value}
            label={SORT_LABEL[value]}
            checked={value === sortBy}
            onSelect={() => {
              setPreference('conversationSort', value)
              onClose()
            }}
          />
        ))}
      </MenuSubmenu>
      <MenuSubmenu label={t('ConversationList.density')} value={DENSITY_LABEL[density]} open={open === 'density'} onOpen={() => setOpen('density')} onClose={closeSubmenu}>
        {CONVERSATION_DENSITIES.map((value) => (
          <MenuRadioItem
            key={value}
            label={DENSITY_LABEL[value]}
            checked={value === density}
            onSelect={() => {
              setPreference('conversationDensity', value)
              onClose()
            }}
          />
        ))}
      </MenuSubmenu>
      {archived > 0 && (
        <>
          <div className="menu-separator" role="separator" />
          <MenuCheckboxItem label={t('ConversationList.showArchived', { archived: archived })} checked={showArchived} onSelect={() => setPreference('showArchivedConversations', !showArchived)} />
        </>
      )}
    </ContextMenu>
  )
}

export function ConversationList() {
  const now = useMinute()
  const conversations = useCore((s) => s.conversations)
  const discussions = useCore((s) => s.discussions)
  const tasks = useCore((s) => s.tasks)
  const selected = useCore((s) => s.selectedConversationId)
  const selectedDiscussion = useCore((s) => s.selectedDiscussionId)
  const selectedTask = useCore((s) => s.selectedId)
  const panes = useSplitPanes()
  // Opening beside the conversation in front: there has to be one, and another to put next to it.
  const splitWith = (conversation: Conversation): 'right' | 'other' | null => {
    const front = section === 'conversations' && selected ? conversations[selected] : undefined
    if (!front || front.id === conversation.id || !canSplit(front) || !canSplit(conversation) || panes?.includes(conversation.id)) return null
    return panes ? 'other' : 'right'
  }
  const section = useCore((s) => s.section)
  const unseen = useCore((s) => s.unseen)
  const squadRuns = useCore((s) => s.squadRuns)
  const groupBy = usePreferences((p) => p.conversationGroup)
  const sortBy = usePreferences((p) => p.conversationSort)
  const pinnedOrder = usePreferences((p) => p.pinnedConversationOrder)
  // Group chats are listed beside conversations where core runs them, and started tasks where core
  // sends their chats; the view menu can keep to one kind.
  const discussionsSupported = useDiscussionsSupported()
  const conversationArchiveSupported = useConversationArchiveSupported()
  const discussionArchiveSupported = useDiscussionArchiveSupported()
  const conversationPinSupported = useConversationPinSupported()
  const tasksListed = useCore((s) => (s.rpc ? attentionSummaryMode(s.rpc) === 'complete' : false))
  const taskRowsSupported = useTaskRowsSupported()
  const kindChoices: readonly Kinds[] = CONVERSATION_KINDS.filter((kind) => (kind !== 'discussions' || discussionsSupported) && (kind !== 'tasks' || tasksListed))
  const savedKinds = usePreferences((p) => p.conversationKinds)
  const kinds = kindChoices.includes(savedKinds) ? savedKinds : 'all'
  // A task's chat is listed as the task's row; a routine's conversation is reached from the
  // routine's history; a group chat member's from the group chat.
  const free = [
    ...Object.values(conversations).filter(isListedConversation).map(conversationItem),
    ...(discussionsSupported ? Object.values(discussions).map(discussionItem) : []),
    ...(tasksListed ? Object.values(tasks).flatMap((task) => {
      const conversation = task.conversationId ? conversations[task.conversationId] : undefined
      return conversation ? [taskItem(task, conversation)] : []
    }) : [])
  ].filter((item) => itemShown(item, kinds))
  const byId = new Map(free.map((item) => [item.id, item]))
  // Archived ones are out of the list unless asked for in the view menu, then in a group of their
  // own at the end; a search finds them either way.
  const all = free.filter((item) => !itemArchived(item))
  const archivedAll = sortItems(free.filter(itemArchived), sortBy, { unseen, squadRuns })
  const showArchived = usePreferences((p) => p.showArchivedConversations)
  const [archivedOpen, setArchivedOpen] = useState(true)
  // Null while the search box is closed. Groups left empty by a search drop out.
  const [query, setQuery] = useState<string | null>(null)
  const needle = query?.trim() ?? ''
  const searching = needle !== ''
  const messageHits = useMessageHits(needle, tasksListed && taskRowsSupported)
  // Null until core has answered this query. Only conversations and tasks' chats are searched by
  // what was said; a hit names the chat, which a task's row holds.
  const hits = messageHits.query === needle ? messageHits.hits : null
  const snippetOf = (item: ListItem) => hits?.get(itemConversation(item)?.id ?? '')?.snippet
  const found = (item: ListItem) => itemMatches(item, needle) || snippetOf(item) !== undefined
  const visible = searching ? all.filter(found) : all
  const groups = arrangeItems(visible, groupBy, sortBy, { unseen, squadRuns, pinnedOrder })
  const archived = searching ? archivedAll.filter(found) : showArchived ? archivedAll : []
  // The open one, a conversation, a group chat or a task, stays in sight in its group.
  const current = section === 'conversations' ? selected : section === 'discussions' ? selectedDiscussion : section === 'tasks' ? selectedTask : null
  // A search opens every group, so nothing it found is folded away.
  const folded = usePreferences((p) => p.foldedConversationGroups)
  const foldKey = (key: string) => `${groupBy}:${key}`
  const legacyFoldKey = (group: ItemGroup) => group.project && group.label !== null ? foldKey(`group:${group.label}`) : undefined
  const wasFolded = (group: ItemGroup) => {
    const legacy = legacyFoldKey(group)
    return folded.includes(foldKey(group.key)) || (legacy !== undefined && folded.includes(legacy))
  }
  const toggleFold = (group: ItemGroup) => {
    const id = foldKey(group.key)
    const legacy = legacyFoldKey(group)
    const next = new Set(folded)
    // Carry over a saved fold by name for groups that now have their own path keys.
    if (legacy && next.delete(legacy)) {
      for (const other of groups) {
        if (legacyFoldKey(other) === legacy) next.add(foldKey(other.key))
      }
    }
    if (!next.delete(id)) next.add(id)
    setPreference('foldedConversationGroups', [...next])
  }
  // How many rows each group shows beyond the first few; a search shows every row anyway.
  const [limits, setLimits] = useState<Record<string, number>>({})
  const limitOf = (key: string) => searching ? Infinity : limits[foldKey(key)] ?? GROUP_LIMIT
  const showMore = (key: string) => setLimits((current) => ({ ...current, [foldKey(key)]: limitOf(key) + GROUP_LIMIT }))
  const showLess = (key: string) => setLimits(({ [foldKey(key)]: _gone, ...rest }) => rest)
  const [menu, setMenu] = useState<{ id: string; at: MenuPoint } | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const [viewAt, setViewAt] = useState<MenuPoint | null>(null)
  const closeView = useCallback(() => setViewAt(null), [])
  const viewButton = useRef<HTMLButtonElement>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [projectMenu, setProjectMenu] = useState<{ path: string; at: MenuPoint } | null>(null)
  const closeProjectMenu = useCallback(() => setProjectMenu(null), [])
  const [renamingProject, setRenamingProject] = useState<string | null>(null)
  const [draggingPinnedId, setDraggingPinnedId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{ id: string; position: 'before' | 'after' } | null>(null)
  const clearPinnedDrag = useCallback(() => {
    setDraggingPinnedId(null)
    setDropTarget(null)
    endConversationDrag()
  }, [])
  const menuItem = menu ? byId.get(menu.id) : undefined
  const density = usePreferences((p) => p.conversationDensity)
  const { peek, rowProps } = useConversationPeek()
  const peekable = peek && !menu && !renamingId && !draggingPinnedId ? peek : null
  const peekedItem = peekable ? byId.get(peekable.id) : undefined
  // A task's row peeks at its chat, which is what the row's activity is about.
  const peeked = peekedItem && peekedItem.kind !== 'discussion' ? peekedItem.conversation : undefined
  const peekedDiscussion = peekedItem?.kind === 'discussion' ? peekedItem.discussion : undefined
  const openMenu = (id: string) => (event: MouseEvent<HTMLElement>) => {
    event.preventDefault()
    setMenu({ id, at: menuPoint(event) })
  }

  const projectStyle = usePreferences((p) => p.projectRowStyle)
  const row = (item: ListItem, heading: GroupBy = 'none', pinnedIds: readonly string[] = []) => {
    const { id } = item
    const project = heading === 'project'
    const simple = project && projectStyle === 'simple'
    const chat = itemConversation(item)
    const hit = searching && chat ? hits?.get(chat.id) : undefined
    const title = itemTitle(item)
    const editing = renamingId === id
    const archived = itemArchived(item)
    const pinned = itemPinned(item)
    const pinnable = !archived && (item.kind === 'discussion' ? true : item.kind === 'task' ? conversationPinSupported && taskRowsSupported : conversationPinSupported && !item.conversation.taskId)
    const mark = simple ? null : item.kind === 'conversation' ? <ConversationMark conversation={item.conversation} />
      : item.kind === 'task' ? <TaskMark task={item.task} conversation={item.conversation} /> : <DiscussionMark discussion={item.discussion} />
    const meta = project ? null : <span className="task-row-meta" data-source={item.kind === 'conversation' && Boolean(item.conversation.source) || undefined}>
      {item.kind === 'conversation' ? <ConversationMeta conversation={item.conversation} heading={heading} />
        : item.kind === 'task' ? <TaskMeta task={item.task} conversation={item.conversation} heading={heading} />
        : <DiscussionMeta discussion={item.discussion} heading={heading} />}
    </span>
    const rename = (value: string) => {
      if (item.kind === 'conversation') void renameConversation(id, value)
      else if (item.kind === 'discussion') void renameDiscussion(id, value)
      else saveTaskText(id, 'title', value)
    }
    const titleContent = <span className="conversation-row-title">
      {!simple && item.kind === 'conversation' && <ConversationIdentity profile={item.conversation.profile} />}
      {editing ? <TitleEditor title={title} label={t(item.kind === 'task' ? 'NewTaskDialog.taskTitle' : item.kind === 'discussion' ? 'DiscussionView.groupChatTitle' : 'ConversationList.conversationTitle')} onSave={rename} onDone={() => setRenamingId(null)} />
        : <span className="task-row-title">{title}</span>}
      {!editing && !simple && item.kind !== 'discussion' && <SourceCommentBadge target={{ kind: item.kind, id }} />}
    </span>
    if (editing) return <li key={id} className="conversation-row-item"><div className="task-row conversation-row" data-renaming>{mark}{titleContent}{meta}</div></li>
    const select = (event: MouseEvent<HTMLElement>) => {
      if (chat && hit) requestChatFind(chat.id, needle, hit.message)
      if (item.kind === 'task') selectTask(id, 'chat')
      else if (item.kind === 'discussion') selectDiscussion(id)
      else if (hasPrimaryModifier(event) && splitWith(item.conversation)) openBeside(id)
      else selectConversation(id)
    }
    const togglePin = () => {
      if (item.kind === 'discussion') void setDiscussionPinned(id, !pinned)
      else void pinConversation(item.conversation.id, !pinned)
    }
    const splitDraggable = item.kind === 'conversation' && canSplit(item.conversation)
    const pinDraggable = pinned && !searching && pinnedIds.length > 1
    const pinnedDropProps = pinDraggable ? {
      'data-dragging': draggingPinnedId === id || undefined,
      'data-drop-position': dropTarget?.id === id ? dropTarget.position : undefined,
      onDragOver: (event: DragEvent<HTMLLIElement>) => {
        const dragged = draggedPinnedItem()
        if (!dragged || !pinnedIds.includes(dragged)) return
        if (dragged === id) {
          if (dropTarget !== null) setDropTarget(null)
          return
        }
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        const rect = event.currentTarget.getBoundingClientRect()
        const position: 'before' | 'after' = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
        setDropTarget((current) => (current?.id === id && current.position === position ? current : { id, position }))
      },
      onDragLeave: (event: DragEvent<HTMLLIElement>) => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) {
          setDropTarget((current) => (current?.id === id ? null : current))
        }
      },
      onDrop: (event: DragEvent<HTMLLIElement>) => {
        const dragged = event.dataTransfer.getData(PINNED_DRAG_TYPE) || draggedPinnedItem()
        if (!dragged || dragged === id || !pinnedIds.includes(dragged)) {
          clearPinnedDrag()
          return
        }
        event.preventDefault()
        const rect = event.currentTarget.getBoundingClientRect()
        const position: 'before' | 'after' = event.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
        const otherPins = pinnedOrder.filter((id) => !pinnedIds.includes(id))
        setPreference('pinnedConversationOrder', [...otherPins, ...reorderPinnedIds(pinnedIds, dragged, id, position)])
        clearPinnedDrag()
      }
    } : {}
    const pinLabel = pinned ? t('ConversationActions.unpin') : t('ConversationActions.pin')
    return <li key={id} className="conversation-row-item" {...pinnedDropProps}><button
      type="button"
      className="task-row conversation-row"
      data-glyph={simple && chat ? conversationGlyph(chat, Boolean(unseen[chat.id])) : undefined}
      data-conversation-id={item.kind === 'conversation' ? id : undefined}
      data-discussion-id={item.kind === 'discussion' ? id : undefined}
      data-task-id={item.kind === 'task' ? id : undefined}
      data-menu-open={menu?.id === id || undefined}
      aria-current={current === id}
      title={project ? hit?.snippet ?? title : undefined}
      {...rowProps(id)}
      {...((splitDraggable || pinDraggable) && {
        draggable: true,
        onDragStart: (event: DragEvent) => {
          startConversationDrag(event.dataTransfer, id, { split: splitDraggable, pinned: pinDraggable })
          if (pinDraggable) setDraggingPinnedId(id)
        },
        onDragEnd: clearPinnedDrag
      })}
      onClick={select}
      onContextMenu={openMenu(id)}
    >
      {mark}{titleContent}
      {project ? <ProjectRowStatus item={item} now={now} /> : item.kind === 'discussion'
        ? <span className="conversation-age">{timeAgo(item.discussion.updatedAt, now)}</span>
        : <span className="conversation-trailing">
          {item.kind === 'conversation' && panes?.includes(id)
            ? <span className="pane-chip" data-active={selected === id} aria-label={t('ConversationList.inPane', { value1: panes.indexOf(id) + 1 })}>{panes.indexOf(id) + 1}</span>
            : <span className="conversation-age">{timeAgo(item.kind === 'task' ? Math.max(item.task.updatedAt, item.conversation.updatedAt) : item.conversation.updatedAt, now)}</span>}
          {item.conversation.context && <ContextUsage context={item.conversation.context} showTokens shape="meter" />}
        </span>}
      {meta}
      {!project && hit?.snippet && <span className="conversation-snippet"><Highlighted text={hit.snippet} query={needle} /></span>}
    </button>{pinnable && <button
      type="button"
      className="icon-button conversation-row-pin"
      data-pinned={pinned || undefined}
      aria-pressed={pinned}
      aria-label={pinLabel}
      title={pinLabel}
      onClick={togglePin}
    ><PinIcon /></button>}</li>
  }

  return (
    <nav className="conversation-list" data-density={density} aria-label={t('ConversationList.conversations')}>
      <header className="task-list-header">
        <h2 className="sidebar-section-title">
          <span className="sidebar-section-icon"><ChatIcon /></span>
          <span>{t('sidebar.conversations')}</span>
          <span className="count">{visible.length}</span>
        </h2>
        <SidebarSearchToggle
          label={t('ConversationList.searchConversations')}
          query={query}
          onToggle={() => setQuery((current) => (current === null ? '' : null))}
        />
        <button
          ref={viewButton}
          type="button"
          className="icon-button sidebar-tool"
          aria-label={t('ConversationList.groupAndSort')}
          aria-haspopup="menu"
          aria-expanded={viewAt !== null}
          data-tooltip={t('ConversationList.groupAndSort')}
          onClick={(event) => {
            const box = event.currentTarget.getBoundingClientRect()
            setViewAt((current) => (current ? null : { x: box.right, y: box.bottom + 4 }))
          }}
        >
          <SlidersIcon />
        </button>
        <button type="button" className="icon-button task-list-add sidebar-add" aria-label={t('ConversationList.newConversation')} onClick={() => newConversation()}><PlusIcon /></button>
      </header>
      {query !== null && (
        <SidebarSearchField label={t('ConversationList.searchConversations')} placeholder={t('ConversationList.titleProjectNameOrChatContent')} query={query} onChange={setQuery} />
      )}
      {kinds !== 'all' && (
        <p className="conversation-list-filter">
          <span>{KINDS_LABEL[kinds]}</span>
          <button type="button" className="icon-button" aria-label={t('ConversationList.showAllKinds')} data-tooltip={t('ConversationList.showAllKinds')} onClick={() => setPreference('conversationKinds', 'all')}><CloseIcon /></button>
        </p>
      )}
      <div id="sidebar-conversations" className="sidebar-section-content">
      {free.length === 0 ? <p className="task-list-empty">{kinds === 'discussions' ? t('ConversationList.noGroupChatsYet') : kinds === 'tasks' ? t('ConversationList.noStartedTasksYet') : t('ConversationList.noConversationsYetClickAtTheTopRight')}</p> :
        visible.length === 0 && archived.length === 0 ? hits && <p className="task-list-empty">{tr('ConversationList.noConversationsMatch', { needle: needle })}</p> :
        groups.map((group) => {
          if (group.label === null) return <ul key={group.key}>{group.items.map((item) => row(item))}</ul>
          const mark = groupMark(group, groupBy)
          const isFolded = !searching && wasFolded(group)
          const pinnedGroup = group.key === 'pinned'
          const pinnedIds = group.items.filter(itemPinned).map((item) => item.id)
          return <section key={group.key} className="conversation-group" data-project-style={groupBy === 'project' ? projectStyle : undefined} data-tree={mark ? '' : undefined} aria-label={group.label}>
            <h3 className="conversation-group-title">
              {group.project && renamingProject === group.project
                ? <TitleEditor title={projectName(group.project)} label={t('ConversationList.projectName')} maxLength={MAX_PROJECT_NAME} onSave={(name) => group.project && renameProject(group.project, name)} onDone={() => setRenamingProject(null)} />
                : <button
                  type="button"
                  className="conversation-group-fold"
                  aria-expanded={!isFolded}
                  onClick={() => toggleFold(group)}
                  onContextMenu={group.project ? (event) => {
                    event.preventDefault()
                    if (group.project) setProjectMenu({ path: group.project, at: menuPoint(event) })
                  } : undefined}
                >
                  {mark ? <span className="conversation-group-mark">{mark}</span> : <ChevronDownIcon />}
                  <span className="conversation-group-label" title={group.project}>{group.label}</span>
                  <span className="count">{group.items.length}</span>
                  {isFolded && <ConversationGroupActivity items={group.items} />}
                  {mark && <ChevronDownIcon />}
                </button>}
              {group.project && renamingProject !== group.project && (
                <button
                  type="button"
                  className="icon-button conversation-group-new sidebar-add"
                  aria-label={t('ConversationList.newConversationIn', { value1: group.label })}
                  title={t('ConversationList.newConversationIn', { value1: group.label })}
                  onClick={() => group.project && void newConversationInProject(group.project)}
                >
                  <PlusIcon />
                </button>
              )}
            </h3>
            {!isFolded && <ul>
              {shownRows(group.items, current, limitOf(group.key)).map((item) => row(item, pinnedGroup ? 'none' : groupBy, pinnedIds))}
              {!searching && group.items.length > GROUP_LIMIT && (() => {
                const hidden = group.items.length - shownRows(group.items, current, limitOf(group.key)).length
                const more = limitOf(group.key) > GROUP_LIMIT
                return (
                  <li className="conversation-group-more-row">
                    {hidden > 0 && (
                      <button type="button" className="conversation-group-more" onClick={() => showMore(group.key)}>
                        {t('ConversationList.showMore', { hidden })}
                        <ChevronDownIcon />
                      </button>
                    )}
                    {more && (
                      <button type="button" className="conversation-group-more" data-beside={hidden > 0 || undefined} aria-expanded onClick={() => showLess(group.key)}>
                        {t('ConversationList.showLess')}
                        {hidden === 0 && <ChevronDownIcon />}
                      </button>
                    )}
                  </li>
                )
              })()}
            </ul>}
          </section>
        })}
      {archived.length > 0 && (
        <section className="conversation-group conversation-archive" aria-label={t('ConversationList.archived')}>
          <h3 className="conversation-group-title">
            <button type="button" className="conversation-group-fold" aria-expanded={searching || archivedOpen} onClick={() => setArchivedOpen(!archivedOpen)}>{tr('ConversationList.archived_718', { value1: <ChevronDownIcon />, value2: <span className="count">{archived.length}</span> })}</button>
          </h3>
          {(searching || archivedOpen) && <ul>{archived.map((item) => row(item))}</ul>}
        </section>
      )}
      </div>
      {peekable && peeked && <ConversationPeek conversation={peeked} row={peekable.row} />}
      {peekable && peekedDiscussion && <DiscussionPeek discussion={peekedDiscussion} row={peekable.row} />}
      {viewAt && <ViewMenu at={viewAt} trigger={viewButton.current} archived={archivedAll.length} kinds={kindChoices} onClose={closeView} />}
      {projectMenu && (() => {
        const archive = projectArchiveStatus(projectMenu.path, { conversations, discussions, tasks }, { conversations: conversationArchiveSupported, discussions: discussionArchiveSupported })
        return (
          <ContextMenu at={projectMenu.at} label={t('GitInspector.actionsFor', { value1: projectName(projectMenu.path) })} onClose={closeProjectMenu}>
            <MenuItem label={t('ConversationList.renameProject')} icon={<PencilIcon />} onSelect={() => {
              closeProjectMenu()
              setRenamingProject(projectMenu.path)
            }} />
            <div className="menu-separator" role="separator" />
            {archive.show && (
              <MenuItem
                label={t('ConversationList.archiveProject')}
                icon={<ArchiveIcon />}
                hint={archive.busy ? t('ConversationList.archiveProjectBusyHint') : null}
                disabled={archive.busy}
                onSelect={() => {
                  const path = projectMenu.path
                  closeProjectMenu()
                  void archiveProject(path)
                }}
              />
            )}
            <MenuItem
              label={t('ConversationList.deleteProject')}
              icon={<TrashIcon />}
              danger
              onSelect={() => {
                const path = projectMenu.path
                closeProjectMenu()
                void deleteProject(path)
              }}
            />
          </ContextMenu>
        )
      })()}
      {menu && menuItem?.kind === 'conversation' && (
        <ConversationContextMenu
          conversation={menuItem.conversation}
          at={menu.at}
          onClose={closeMenu}
          onRename={() => setRenamingId(menuItem.id)}
          onHandoff={() => beginHandoff(menuItem.conversation)}
          split={splitWith(menuItem.conversation)}
        />
      )}
      {menu && menuItem?.kind === 'discussion' && (
        <DiscussionContextMenu discussion={menuItem.discussion} at={menu.at} onClose={closeMenu} onRename={() => setRenamingId(menuItem.id)} />
      )}
      {menu && menuItem?.kind === 'task' && (
        <TaskContextMenu task={menuItem.task} chat={menuItem.conversation} at={menu.at} onClose={closeMenu} onRename={() => setRenamingId(menuItem.id)} />
      )}
    </nav>
  )
}
