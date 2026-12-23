import { ContextMenu } from "@base-ui/react/context-menu";
import type { CloseScope } from "../recent";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  X,
  ListX,
  ArrowLeftToLine,
  ArrowRightToLine,
  RotateCcw,
  SquareMinus,
} from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { Req } from "../model";

import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensors,
  useSensor,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  sortableKeyboardCoordinates,
  horizontalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { restrictToHorizontalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { folderPath, type Folder } from "../project";

function SortableTab({
  item,
  selected,
  targeted,
  title,
  activate,
  close,
  rename,
}: {
  item: Req;
  selected: boolean;
  targeted: boolean;
  title: string;
  activate: () => void;
  close: () => void;
  rename: () => void;
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });
  return (
    <div
      ref={setNodeRef}
      data-tab-id={item.id}
      data-context-target={targeted || undefined}
      className={selected ? "current" : ""}
      data-dragging={isDragging || undefined}
      style={{
        transform: CSS.Translate.toString(transform),
        transition: matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "none"
          : transition,
      }}
      onMouseDown={(e) => {
        if (e.button === 1) e.preventDefault();
      }}
      onAuxClick={(e) => {
        if (e.button === 1) close();
      }}
    >
      <button
        {...attributes}
        {...listeners}
        ref={setActivatorNodeRef}
        title={title}
        aria-pressed={selected}
        onClick={activate}
        onDoubleClick={rename}
      >
        <b className={item.method}>{item.method}</b>
        <span className="truncate">{item.name}</span>
      </button>
      <button
        aria-label={"Close " + item.name}
        title="Close tab"
        onClick={close}
      >
        <X />
      </button>
    </div>
  );
}
export function RequestTabs({
  visible,
  folders,
  reorder,
  active,
  select,
  close,
  reopen,
  add,
  rename,
}: {
  visible: Req[];
  folders: Folder[];
  reorder: (order: string[]) => void;
  active: string;
  select: (r: Req) => void;
  close: (id: string, scope: CloseScope) => void;
  reopen?: () => void;
  add: () => void;
  rename: () => void;
}) {
  const ids = visible.map((r) => r.id);
  const [target, setTarget] = useState<string | null>(null);
  const index = target === null ? -1 : ids.indexOf(target);
  const actions: [CloseScope, string, typeof X, boolean][] = [
    ["one", "Close tab", X, false],
    ["others", "Close other tabs", SquareMinus, ids.length < 2],
    ["left", "Close tabs to the left", ArrowLeftToLine, index <= 0],
    [
      "right",
      "Close tabs to the right",
      ArrowRightToLine,
      index >= ids.length - 1,
    ],
    ["all", "Close all tabs", ListX, false],
  ];
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const viewport = useRef<HTMLDivElement>(null);
  const create = useRef<HTMLButtonElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  const [left, setLeft] = useState(false);
  const [right, setRight] = useState(false);

  function edges(el: HTMLDivElement) {
    setLeft(el.scrollLeft > 0.5);
    setRight(el.scrollWidth - el.clientWidth - el.scrollLeft > 0.5);
  }

  useLayoutEffect(() => {
    const scroller = viewport.current!;
    const content = track.current!;
    const row = scroller.parentElement!;
    const addButton = create.current!;
    // Measure against the space without arrows so showing them cannot
    // cause a permanent overflow when the window grows again.
    function measure() {
      setOverflow(
        content.offsetWidth + addButton.offsetWidth > row.clientWidth,
      );
      edges(scroller);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    observer.observe(addButton);
    observer.observe(content);
    observer.observe(scroller);
    measure();
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    track.current
      ?.querySelector(".current")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    edges(viewport.current!);
  }, [active, overflow]);

  function scroll(direction: number) {
    const el = viewport.current!;
    el.scrollBy({
      left: direction * Math.ceil(el.clientWidth * 0.8),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <div className="tab-row" role="group" aria-label="Recent requests">
      {overflow && (
        <button
          className="tab-arrow"
          disabled={!left}
          aria-label="Scroll tabs left"
          onClick={() => scroll(-1)}
        >
          <ChevronLeft />
        </button>
      )}
      <div
        className="tab-viewport"
        ref={viewport}
        onScroll={(e) => edges(e.currentTarget)}
      >
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          modifiers={[restrictToHorizontalAxis]}
          onDragEnd={({ active, over }) => {
            if (!over || active.id === over.id) return;
            const from = ids.indexOf(String(active.id)),
              to = ids.indexOf(String(over.id));
            if (from !== -1 && to !== -1) reorder(arrayMove(ids, from, to));
          }}
        >
          <ContextMenu.Root
            onOpenChange={(open, details) => {
              if (!open) return;
              const el = details.event.target;
              const id =
                el instanceof Element
                  ? el.closest<HTMLElement>("[data-tab-id]")?.dataset.tabId
                  : undefined;
              if (id) setTarget(id);
              else details.cancel();
            }}
            onOpenChangeComplete={(open) => {
              if (!open) setTarget(null);
            }}
          >
            <ContextMenu.Trigger className="request-tabs" ref={track}>
              <SortableContext
                items={ids}
                strategy={horizontalListSortingStrategy}
              >
                {visible.map((x) => (
                  <SortableTab
                    key={x.id}
                    item={x}
                    selected={x.id === active}
                    targeted={target === x.id}
                    title={
                      (x.folderId
                        ? folderPath(folders, x.folderId) + " / "
                        : "") +
                      x.name +
                      "\n" +
                      x.method +
                      " " +
                      x.url
                    }
                    activate={() => select(x)}
                    close={() => close(x.id, "one")}
                    rename={rename}
                  />
                ))}
              </SortableContext>
            </ContextMenu.Trigger>
            <ContextMenu.Portal container={document.getElementById("overlays")}>
              <ContextMenu.Positioner className="z-50" sideOffset={3}>
                <ContextMenu.Popup className="action-menu tab-menu">
                  {actions.map(([scope, label, Icon, disabled]) => (
                    <ContextMenu.Item
                      key={scope}
                      disabled={disabled}
                      onClick={() => target && close(target, scope)}
                    >
                      <Icon />
                      {label}
                    </ContextMenu.Item>
                  ))}
                  <ContextMenu.Separator />
                  <ContextMenu.Item disabled={!reopen} onClick={reopen}>
                    <RotateCcw />
                    Reopen closed tab
                  </ContextMenu.Item>
                </ContextMenu.Popup>
              </ContextMenu.Positioner>
            </ContextMenu.Portal>
          </ContextMenu.Root>
        </DndContext>
      </div>
      <button ref={create} title="New request" onClick={add}>
        <Plus />
      </button>
      {overflow && (
        <button
          className="tab-arrow"
          disabled={!right}
          aria-label="Scroll tabs right"
          onClick={() => scroll(1)}
        >
          <ChevronRight />
        </button>
      )}
    </div>
  );
}
