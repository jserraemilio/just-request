import { useRename } from "./InlineRename";
import { sidebarMethod } from "./sidebarMethod";
import { ChevronRight, Folder as FolderIcon } from "lucide-react";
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
import { useEffect, useRef, type ReactNode } from "react";
import type { Folder, Project } from "../project";
import { toast } from "sonner";
import type { Req } from "../model";
import { treeKey, moveTreeItem, type TreeItem, type Placement } from "../tree";

const peers = (a: TreeItem, b: TreeItem) => a.parentId === b.parentId;

// Each folder covers its whole branch. Resolve the deepest visible target first.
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
  const branch = droppableContainers.find((n) => n.id === active.id)?.node
    .current;
  // Clipped rows can extend behind the sidebar header or footer.
  if (point) {
    const viewport = branch?.closest(".tree")?.getBoundingClientRect();
    if (viewport && (point.y < viewport.top || point.y > viewport.bottom))
      return [];
  }
  let hit:
    { id: string; data: { placement: Placement; item: TreeItem } } | undefined;
  let best = Infinity;
  for (const node of droppableContainers) {
    const item: TreeItem = node.data.current!.item;
    const rect = droppableRects.get(node.id);
    if (!rect || (!point && !peers(source, item))) continue;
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
    // Never fall back to an ancestor when hovering the dragged subtree.
    if (source.kind === "folder" && branch?.contains(node.node.current)) {
      hit = undefined;
      continue;
    }
    const height =
      node.data.current!.handle.current?.offsetHeight ?? rect.height;
    const fraction = point ? (point.y - rect.top) / height : 0;
    let placement: Placement = rect.top > origin.top ? "after" : "before";
    if (point) {
      if (item.kind === "request")
        placement = fraction > 0.5 ? "after" : "before";
      else if (fraction < 0.25) placement = "before";
      else if (fraction >= 0.75 && fraction <= 1) placement = "after";
      else placement = "inside";
    }
    hit = { id: treeKey(item), data: { item, placement } };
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
            <b className={item.method}>{sidebarMethod(item.method)}</b>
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
        try {
          const result = moveTreeItem(
            project,
            active.data.current!.item,
            target.item,
            target.placement,
          );
          if (result) commit(result.change, result.destination);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : String(error));
        }
      }}
    >
      {children}
      <Ghost />
    </DndContext>
  );
}

function useTreeRow(item: TreeItem, disabled: boolean) {
  const id = treeKey(item);
  const drag = useDraggable({ id, data: { item }, disabled });
  const drop = useDroppable({ id, data: { item, handle: drag.node } });
  const { active, collisions } = useDndContext();
  const hit = collisions?.[0];
  const placement =
    hit?.id === id && id !== active?.id ? hit.data?.placement : undefined;
  return {
    container: {
      ref: drop.setNodeRef,
      "data-placement": placement,
      "data-nesting":
        (placement === "inside" &&
          active?.data.current?.item.kind === "folder") ||
        undefined,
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
  contextTarget,
  select,
}: {
  request: Req;
  depth: number;
  disabled: boolean;
  selected: boolean;
  contextTarget: boolean;
  select: (r: Req) => void;
}) {
  const input = useRename("request", r.id, r.name);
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
    <div
      {...row.container}
      data-context-target={contextTarget || undefined}
      data-request-id={r.id}
      className="request-node"
    >
      {input ? (
        <div className="item editing-name">
          <b className={r.method}>{sidebarMethod(r.method)}</b>
          {input}
        </div>
      ) : (
        <button
          {...row.handle}
          aria-label={r.method + " " + r.name}
          title={r.name + " · " + r.method + " " + r.url}
          aria-current={selected ? "true" : undefined}
          className="item"
          onClick={() => select(r)}
        >
          <b className={r.method}>{sidebarMethod(r.method)}</b>
          <span className="truncate">{r.name}</span>
        </button>
      )}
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
  selected,
  contextTarget,
  toggle,
}: {
  folder: Folder;
  depth: number;
  disabled: boolean;
  children: ReactNode;
  actions: ReactNode;
  shown: boolean;
  selected: boolean;
  contextTarget: boolean;
  toggle: () => void;
}) {
  const input = useRename("folder", folder.id, folder.name);
  const row = useTreeRow({ kind: "folder", ...folder, depth }, disabled);
  const open = useRef(toggle);
  open.current = toggle;
  const hovering = row.container["data-placement"] === "inside";
  useEffect(() => {
    if (shown || !hovering) return;
    const timer = window.setTimeout(() => open.current(), 550);
    return () => window.clearTimeout(timer);
  }, [shown, hovering]);
  return (
    <div
      {...row.container}
      className="tree-node"
      style={
        { "--indent": Math.min(depth * 14, 94) + "px" } as React.CSSProperties
      }
    >
      <div
        data-context-target={contextTarget || undefined}
        data-folder-id={folder.id}
        className="folder-row"
      >
        {input ? (
          <div className="groupRow editing-name">
            <ChevronRight style={{ transform: shown ? "rotate(90deg)" : "" }} />
            <FolderIcon />
            {input}
          </div>
        ) : (
          <button
            {...row.handle}
            className="groupRow"
            title={folder.name}
            aria-expanded={shown}
            aria-current={selected ? "true" : undefined}
            onClick={toggle}
          >
            <ChevronRight style={{ transform: shown ? "rotate(90deg)" : "" }} />
            <FolderIcon />
            <span className="truncate">{folder.name}</span>
          </button>
        )}
        {actions}
      </div>
      {shown && <div className="tree-children">{children}</div>}
    </div>
  );
}
