import { ChevronRight, FolderOpen, Folder as FolderIcon } from "lucide-react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useDraggable,
  useDroppable,
  useDndContext,
  useSensor,
  useSensors,
  type CollisionDetection,
  type KeyboardCoordinateGetter,
  type Modifier,
} from "@dnd-kit/core";
import { type ReactNode } from "react";
import type { Folder, Project } from "../project";
import type { Req } from "../model";
import { moveTreeItem, type TreeItem, type Placement } from "../tree";

const keyOf = (item: TreeItem) => item.kind + ":" + item.id;
const peers = (a: TreeItem, b: TreeItem) =>
  a.kind === b.kind && a.parentId === b.parentId;

// A folder covers its entire branch. For requests the deepest hit wins.
const locate: CollisionDetection = ({
  active,
  droppableContainers,
  droppableRects,
  pointerCoordinates: point,
  collisionRect,
}) => {
  const source: TreeItem = active.data.current!.item;
  const origin = droppableRects.get(active.id);
  if (!origin) return [];
  // Clipped rows can extend behind the sidebar header or footer.
  if (point) {
    const viewport = droppableContainers
      .find((n) => n.id === active.id)
      ?.node.current?.closest(".tree")
      ?.getBoundingClientRect();
    if (viewport && (point.y < viewport.top || point.y > viewport.bottom))
      return [];
  }
  let hit:
    { id: string; data: { placement: Placement; item: TreeItem } } | undefined;
  let best = Infinity;
  for (const node of droppableContainers) {
    const item: TreeItem = node.data.current!.item;
    const rect = droppableRects.get(node.id);
    if (!rect || ((source.kind === "folder" || !point) && !peers(source, item)))
      continue;
    if (
      point &&
      (point.x < rect.left ||
        point.x > rect.right ||
        point.y < rect.top ||
        point.y > rect.bottom)
    )
      continue;
    const score = point ? -item.depth : Math.abs(rect.top - collisionRect.top);
    if (score >= best) continue;
    best = score;
    const inside = source.kind === "request" && item.kind === "folder";
    const after = point
      ? point.y >
        rect.top +
          (node.data.current!.handle.current?.offsetHeight ?? rect.height) / 2
      : rect.top > origin.top;
    hit = {
      id: keyOf(item),
      data: { item, placement: inside ? "inside" : after ? "after" : "before" },
    };
  }
  return hit ? [hit] : [];
};

const step: KeyboardCoordinateGetter = (
  event,
  { context, currentCoordinates },
) => {
  if (!["ArrowUp", "ArrowDown"].includes(event.code) || !context.active) return;
  event.preventDefault();
  const down = event.code === "ArrowDown";
  const source = context.active.data.current!.item;
  const rows = context.droppableContainers
    .getEnabled()
    .filter((n) => peers(source, n.data.current!.item))
    .map((n) => context.droppableRects.get(n.id)?.top)
    .filter((y): y is number => y !== undefined)
    .sort((a, b) => a - b);
  const next = (down ? rows : rows.reverse()).find((y) =>
    down ? y > currentCoordinates.y + 1 : y < currentCoordinates.y - 1,
  );
  if (next !== undefined) return { ...currentCoordinates, y: next };
};

const followPointer: Modifier = ({
  transform,
  activatorEvent,
  activeNodeRect,
}) => {
  if (!(activatorEvent instanceof PointerEvent) || !activeNodeRect)
    return transform;
  return {
    ...transform,
    x: transform.x + activatorEvent.clientX - activeNodeRect.left + 14,
    y: transform.y + activatorEvent.clientY - activeNodeRect.top + 12,
  };
};

function Ghost() {
  const { active } = useDndContext();
  const item: TreeItem | undefined = active?.data.current?.item;
  return (
    <DragOverlay
      dropAnimation={null}
      modifiers={[followPointer]}
      style={{ pointerEvents: "none" }}
    >
      {item && (
        <div aria-hidden className="tree-ghost">
          {item.kind === "folder" ? (
            <FolderIcon />
          ) : (
            <b className={item.method}>{item.method}</b>
          )}
          <span className="truncate">{item.name}</span>
        </div>
      )}
    </DragOverlay>
  );
}

export function TreeDrag({
  project,
  commit,
  children,
}: {
  project: Project;
  commit: (change: Partial<Project>, destination?: string) => void;
  children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: step }),
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={locate}
      onDragEnd={({ active, collisions }) => {
        const target = collisions?.[0]?.data;
        if (!target) return;
        const result = moveTreeItem(
          project,
          active.data.current!.item,
          target.item,
          target.placement,
        );
        if (result) commit(result.change, result.destination);
      }}
    >
      {children}
      <Ghost />
    </DndContext>
  );
}

function useTreeRow(item: TreeItem, disabled: boolean) {
  const id = keyOf(item);
  const drag = useDraggable({ id, data: { item }, disabled });
  const drop = useDroppable({ id, data: { item, handle: drag.node } });
  const { active, collisions } = useDndContext();
  const hit = collisions?.[0];
  return {
    container: {
      ref: drop.setNodeRef,
      "data-placement":
        hit?.id === id && id !== active?.id ? hit.data?.placement : undefined,
    },
    handle: {
      ref: drag.setNodeRef,
      ...(!disabled && drag.attributes),
      ...drag.listeners,
      "data-grab": disabled
        ? undefined
        : drag.isDragging
          ? "dragging"
          : "ready",
    },
  };
}

export function RequestNode({
  request: r,
  depth,
  disabled,
  selected,
  select,
}: {
  request: Req;
  depth: number;
  disabled: boolean;
  selected: boolean;
  select: (r: Req) => void;
}) {
  const row = useTreeRow(
    {
      kind: "request",
      id: r.id,
      name: r.name,
      method: r.method,
      parentId: r.folderId,
      depth,
    },
    disabled,
  );
  return (
    <div {...row.container} className="request-node">
      <button
        {...row.handle}
        title={r.name + " · " + r.url}
        aria-current={selected ? "true" : undefined}
        className={"item " + (selected ? "selected" : "")}
        onClick={() => select(r)}
      >
        <b className={r.method}>{r.method}</b>
        <span className="truncate">{r.name}</span>
      </button>
    </div>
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
  const row = useTreeRow({ kind: "folder", ...folder, depth }, disabled);
  return (
    <div
      {...row.container}
      className="tree-node"
      style={
        { "--indent": Math.min(depth * 14, 94) + "px" } as React.CSSProperties
      }
    >
      <div className="folder-row">
        <button
          {...row.handle}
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
