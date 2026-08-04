import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core'
import type { CSSProperties, ReactNode } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

export { arrayMove }

/** Pointer + keyboard sensors with a small activation distance so inputs stay editable. */
export function useSortableSensors() {
  return useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  )
}

export function DragHandle({
  attributes,
  listeners,
  className = '',
  label = 'Drag to reorder',
}: {
  attributes: DraggableAttributes
  listeners?: DraggableSyntheticListeners
  className?: string
  label?: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`cursor-grab touch-none rounded px-1.5 py-1 text-cream/35 transition hover:bg-cream/5 hover:text-gold active:cursor-grabbing ${className}`}
      {...attributes}
      {...listeners}
    >
      ⠿
    </button>
  )
}

/** Reassign contiguous sortOrder values after a visual reorder. */
export function withContiguousSortOrder<T extends { sortOrder: number }>(
  items: T[],
): T[] {
  return items.map((item, index) =>
    item.sortOrder === index ? item : { ...item, sortOrder: index },
  )
}

export function reorderById<T extends { id: string }>(
  items: T[],
  activeId: UniqueIdentifier,
  overId: UniqueIdentifier,
): T[] | null {
  const oldIndex = items.findIndex((item) => item.id === activeId)
  const newIndex = items.findIndex((item) => item.id === overId)
  if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return null
  return arrayMove(items, oldIndex, newIndex)
}

interface SortableListProps<T extends { id: string }> {
  items: T[]
  onReorder: (next: T[]) => void
  children: ReactNode
  className?: string
  /** Rendered as the SortableContext child wrapper element type. Defaults to div. */
  as?: 'div' | 'ul' | 'tbody'
}

/** Vertical sortable list wrapper (div / ul / tbody). */
export function SortableList<T extends { id: string }>({
  items,
  onReorder,
  children,
  className,
  as = 'div',
}: SortableListProps<T>) {
  const sensors = useSortableSensors()
  const ids = items.map((item) => item.id)

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const next = reorderById(items, active.id, over.id)
    if (next) onReorder(next)
  }

  const context = (
    <SortableContext items={ids} strategy={verticalListSortingStrategy}>
      {children}
    </SortableContext>
  )

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      {as === 'tbody' ? (
        <tbody className={className}>{context}</tbody>
      ) : as === 'ul' ? (
        <ul className={className}>{context}</ul>
      ) : (
        <div className={className}>{context}</div>
      )}
    </DndContext>
  )
}

export function useRowSortable(id: string) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id })

  const style: CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition,
    position: isDragging ? 'relative' : undefined,
    zIndex: isDragging ? 10 : undefined,
    opacity: isDragging ? 0.85 : undefined,
  }

  return { attributes, listeners, setNodeRef, style, isDragging }
}
