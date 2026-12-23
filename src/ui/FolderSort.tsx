import { ChevronRight, FolderOpen, Folder as FolderIcon } from "lucide-react";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  sortableKeyboardCoordinates,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { ReactNode } from "react";
import type { Folder } from "../project";

// Keep dragging local to one level. Changing parent is an explicit Move action.
const siblings: CollisionDetection = (args) => {
  const droppableContainers = args.droppableContainers.filter(
    (c) => c.data.current?.parentId === args.active.data.current?.parentId,
  );
  const detect = args.pointerCoordinates ? pointerWithin : closestCenter;
  return detect({ ...args, droppableContainers });
};

export function FolderSort({
  folders,
  reorder,
  children,
}: {
  folders: Folder[];
  reorder: (folders: Folder[]) => void;
  children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={siblings}
      modifiers={[restrictToVerticalAxis]}
      onDragEnd={({ active, over }) => {
        if (!over || active.id === over.id) return;
        const from = folders.findIndex((f) => f.id === active.id),
          to = folders.findIndex((f) => f.id === over.id);
        if (
          from >= 0 &&
          to >= 0 &&
          folders[from].parentId === folders[to].parentId
        )
          reorder(arrayMove(folders, from, to));
      }}
    >
      {children}
    </DndContext>
  );
}
export function FolderLevel({
  items,
  children,
}: {
  items: Folder[];
  children: ReactNode;
}) {
  return (
    <SortableContext items={items} strategy={verticalListSortingStrategy}>
      {children}
    </SortableContext>
  );
}
export function FolderNode({
  folder,
  depth,
  disabled,
  children,
  actions,
  shown,
  toggle,
}: {
  folder: Folder;
  depth: number;
  disabled: boolean;
  children: ReactNode;
  actions: ReactNode;
  shown: boolean;
  toggle: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: folder.id,
    data: { parentId: folder.parentId },
    disabled,
  });
  return (
    <div
      ref={setNodeRef}
      className="tree-node"
      data-dragging={isDragging || undefined}
      style={
        {
          "--indent": Math.min(depth * 14, 94) + "px",
          transform: CSS.Translate.toString(transform),
          transition: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "none"
            : transition,
        } as React.CSSProperties
      }
    >
      <div className="folder-row">
        <button
          {...(!disabled && attributes)}
          {...listeners}
          ref={setActivatorNodeRef}
          className="groupRow"
          title={folder.name}
          aria-expanded={shown}
          onClick={toggle}
        >
          <ChevronRight style={{ transform: shown ? "rotate(90deg)" : "" }} />
          {shown ? <FolderOpen /> : <FolderIcon />}
          <span className="truncate">{folder.name}</span>
        </button>
        {actions}
      </div>
      {children}
    </div>
  );
}
