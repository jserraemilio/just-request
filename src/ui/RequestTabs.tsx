import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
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
  title,
  activate,
  close,
  rename,
}: {
  item: Req;
  selected: boolean;
  title: string;
  activate: () => void;
  close?: () => void;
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
        if (e.button === 1) close?.();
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
      {close && (
        <button
          aria-label={"Close " + item.name}
          title="Close tab"
          onClick={close}
        >
          <X />
        </button>
      )}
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
  add,
  rename,
}: {
  visible: Req[];
  folders: Folder[];
  reorder: (order: string[]) => void;
  active: string;
  select: (r: Req) => void;
  close: (r: Req) => void;
  add: () => void;
  rename: () => void;
}) {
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
          <div className="request-tabs" ref={track}>
            <SortableContext
              items={ids}
              strategy={horizontalListSortingStrategy}
            >
              {visible.map((x) => (
                <SortableTab
                  key={x.id}
                  item={x}
                  selected={x.id === active}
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
                  close={visible.length > 1 ? () => close(x) : undefined}
                  rename={rename}
                />
              ))}
            </SortableContext>
          </div>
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
