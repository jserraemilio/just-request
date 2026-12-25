import { useRename } from "./InlineRename";
import { overlays } from "./overlays";
import { ContextMenu } from "@base-ui/react/context-menu";
import type { CloseScope } from "../recent";
import {
  LocateFixed,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pin,
  PinOff,
  Pencil,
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
  dirty,
  selected,
  targeted,
  pinned,
  title,
  activate,
  close,
  rename,
}: {
  item: Req;
  dirty: boolean;
  selected: boolean;
  targeted: boolean;
  pinned: boolean;
  title: string;
  activate: () => void;
  close: () => void;
  rename: () => void;
}) {
  const input = useRename("tab", item.id, item.name);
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
      data-dirty={dirty || undefined}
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
      {input ? (
        <div className="editing-name">
          <b className={item.method}>{item.method}</b>
          {input}
        </div>
      ) : (
        <button
          {...attributes}
          {...listeners}
          ref={setActivatorNodeRef}
          aria-description={dirty ? "Unsaved changes" : undefined}
          title={title}
          aria-pressed={selected}
          onClick={activate}
          onDoubleClick={rename}
        >
          {pinned && <Pin className="pin-icon" aria-label="Pinned" />}
          <b className={item.method}>{item.method}</b>
          <span className="truncate">{item.name}</span>
        </button>
      )}
      <button
        aria-label={"Close " + item.name}
        title="Close tab"
        onClick={close}
      >
        {dirty && <i className="unsaved-dot" title="Unsaved changes" />}
        <X />
      </button>
    </div>
  );
}

type StripProps = {
  visible: Req[];
  dirty: Set<string>;
  folders: Folder[];
  reorder: (order: string[]) => void;
  active: string;
  select: (r: Req) => void;
  close: (id: string, scope: CloseScope) => void;
  add: () => void;
  rename: (id: string) => void;
};

export function RequestTabs({
  pinned,
  pin,
  reopen,
  reveal,
  ...props
}: StripProps & {
  pinned: number;
  pin: (id: string) => void;
  reopen?: () => void;
  reveal: (item: Req) => void;
}) {
  const { active, visible, close, reorder } = props;
  const ids = visible.map((r) => r.id);
  const [target, setTarget] = useState<string | null>(null);
  const index = target === null ? -1 : ids.indexOf(target);
  const toolbar = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = toolbar.current!;
    function wheel(event: WheelEvent) {
      if (
        event.ctrlKey ||
        event.metaKey ||
        !event.deltaY ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY)
      )
        return;
      const underPointer =
        event.target instanceof Element
          ? event.target
              .closest(".tab-row")
              ?.querySelector<HTMLElement>(".tab-viewport")
          : null;
      // A short pinned strip should not block scrolling the other tabs.
      const pane =
        underPointer && underPointer.scrollWidth > underPointer.clientWidth
          ? underPointer
          : Array.from(row.querySelectorAll<HTMLElement>(".tab-viewport"))
              .reverse()
              .find((el) => el.scrollWidth > el.clientWidth);
      if (!pane) return;
      event.preventDefault();
      const unit =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? 32
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? pane.clientWidth
            : 1;
      pane.scrollLeft += event.deltaY * unit;
    }
    row.addEventListener("wheel", wheel, { passive: false });
    return () => row.removeEventListener("wheel", wheel);
  }, []);
  const isPinned = index >= 0 && index < pinned;
  const actions: [CloseScope, string, typeof X, boolean][] = [
    ["one", "Close tab", X, false],
    [
      "others",
      "Close other tabs",
      SquareMinus,
      ids.length - pinned <= (isPinned ? 0 : 1),
    ],
    ["left", "Close tabs to the left", ArrowLeftToLine, index <= pinned],
    [
      "right",
      "Close tabs to the right",
      ArrowRightToLine,
      Math.max(index + 1, pinned) >= ids.length,
    ],
    ["all", "Close all tabs", ListX, pinned === ids.length],
  ];
  return (
    <ContextMenu.Root
      onOpenChange={(open, details) => {
        if (!open) return;
        const el = details.event.target;
        const id =
          el instanceof Element
            ? el.closest<HTMLElement>("[data-tab-id]")?.dataset.tabId
            : undefined;
        setTarget(id ?? active);
      }}
      onOpenChangeComplete={(open) => {
        if (!open) setTarget(null);
      }}
    >
      <ContextMenu.Trigger ref={toolbar} className="request-toolbar">
        <div className="tab-groups" role="group" aria-label="Recent requests">
          {pinned > 0 && (
            <TabStrip
              {...props}
              pinned
              target={target}
              visible={visible.slice(0, pinned)}
              reorder={(order) => reorder([...order, ...ids.slice(pinned)])}
            />
          )}
          <TabStrip
            {...props}
            pinned={false}
            target={target}
            visible={visible.slice(pinned)}
            reorder={(order) => reorder([...ids.slice(0, pinned), ...order])}
          />
        </div>
      </ContextMenu.Trigger>
      <ContextMenu.Portal container={overlays}>
        <ContextMenu.Positioner className="z-50" sideOffset={3}>
          <ContextMenu.Popup className="action-menu tab-menu">
            <ContextMenu.Item onClick={() => target && props.rename(target)}>
              <Pencil />
              Rename request
            </ContextMenu.Item>
            <ContextMenu.Item onClick={() => target && pin(target)}>
              {isPinned ? <PinOff /> : <Pin />}
              {isPinned ? "Unpin tab" : "Pin tab"}
            </ContextMenu.Item>
            <ContextMenu.Separator />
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
            <ContextMenu.Separator />
            <ContextMenu.Item
              disabled={index < 0}
              onClick={() => {
                if (index >= 0) reveal(visible[index]);
              }}
            >
              <LocateFixed />
              Reveal in sidebar
            </ContextMenu.Item>
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
function TabStrip({
  dirty,
  visible,
  folders,
  reorder,
  active,
  select,
  close,
  add,
  rename,
  pinned,
  target,
}: StripProps & { pinned: boolean; target: string | null }) {
  const ids = visible.map((r) => r.id);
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
    const addButton = create.current;
    // Measure against the space without arrows so showing them cannot
    // cause a permanent overflow when the window grows again.
    function measure() {
      if (pinned)
        row.style.setProperty(
          "--pinned-width",
          content.getBoundingClientRect().width + "px",
        );
      setOverflow(
        content.offsetWidth + (addButton?.offsetWidth ?? 0) > row.clientWidth,
      );
      edges(scroller);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    if (addButton) observer.observe(addButton);
    observer.observe(content);
    observer.observe(scroller);
    measure();
    return () => observer.disconnect();
  }, [pinned]);
  useLayoutEffect(() => {
    track.current
      ?.querySelector(".current")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
    edges(viewport.current!);
  }, [active, overflow, visible.length]);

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
    <div className="tab-row" data-pinned={pinned || undefined}>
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
          <div className="request-tabs" ref={track}>
            <SortableContext
              items={ids}
              strategy={horizontalListSortingStrategy}
            >
              {visible.map((x) => (
                <SortableTab
                  key={x.id}
                  item={x}
                  dirty={dirty.has(x.id)}
                  selected={x.id === active}
                  targeted={target === x.id}
                  pinned={pinned}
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
                  rename={() => rename(x.id)}
                />
              ))}
            </SortableContext>
          </div>
        </DndContext>
      </div>
      {!pinned && (
        <button ref={create} title="New request" onClick={add}>
          <Plus />
        </button>
      )}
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
