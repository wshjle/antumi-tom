// A conversation dragged out of the list, to open beside the one in view, or a pinned row dragged
// within the pinned group to reorder it. Which one it is can be read from DataTransfer only on
// drop, so the list also notes it here while it is on the way.
export const CONVERSATION_DRAG_TYPE = 'application/x-antumi-conversation'
export const PINNED_DRAG_TYPE = 'application/x-antumi-pinned-item'

let dragging: string | null = null
let draggingPinned: string | null = null

export function startConversationDrag(transfer: DataTransfer, id: string, options: { split?: boolean; pinned?: boolean } = {}): void {
  const { split = true, pinned = false } = options
  if (split) {
    transfer.setData(CONVERSATION_DRAG_TYPE, id)
    dragging = id
  }
  if (pinned) {
    transfer.setData(PINNED_DRAG_TYPE, id)
    draggingPinned = id
  }
  transfer.effectAllowed = 'move'
}

export function endConversationDrag(): void {
  dragging = null
  draggingPinned = null
}

export function draggedConversation(): string | null {
  return dragging
}

export function draggedPinnedItem(): string | null {
  return draggingPinned
}
