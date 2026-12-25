import { useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { EnvironmentColor } from "./EnvironmentColor";
import { ContextMenu } from "@base-ui/react/context-menu";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensors,
  useSensor,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  arrayMove,
} from "@dnd-kit/sortable";
import {
  restrictToVerticalAxis,
  restrictToHorizontalAxis,
  restrictToParentElement,
} from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import {
  Check,
  Copy,
  GripVertical,
  Palette,
  Pencil,
  Trash2,
} from "lucide-react";
import { InlineRename } from "./InlineRename";
import { overlays } from "./overlays";
import type { DraftVariable } from "./VariableTable";

export type DraftEnvironment = {
  id: string;
  name: string;
  color: string | null;
  variables: DraftVariable[];
};
type Actions = {
  suggestedName: string;
  selected: string;
  active: string;
  editing: string;
  choose: (id: string) => void;
  edit: (id: string) => void;
  finish: (env: DraftEnvironment, name?: string) => void;
  duplicate: (env: DraftEnvironment) => void;
  openColor: () => void;
  changeColor: (id: string, color: string | null) => void;
  remove: (env: DraftEnvironment) => void;
};
function Row({
  suggestedName,
  env,
  selected,
  active,
  editing,
  choose,
  edit,
  finish,
  duplicate,
  remove,
  openColor,
  changeColor,
  canMove,
}: Actions & { env: DraftEnvironment; canMove: boolean }) {
  const { id, name, color } = env;
  const [colorOpen, setColorOpen] = useState(false);
  function showColor(open: boolean) {
    if (open) openColor();
    setColorOpen(open);
  }
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !canMove });
  return (
    <div
      ref={setNodeRef}
      className="scope-row"
      data-selected={id === selected}
      data-dragging={isDragging || undefined}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      {editing === id ? (
        <span className="editing-name">
          <InlineRename
            label="Environment"
            name={name}
            initialText={name || suggestedName}
            finish={(value) => finish(env, value)}
          />
        </span>
      ) : (
        <ContextMenu.Root>
          <ContextMenu.Trigger className="scope-actions">
            <Popover.Root open={colorOpen} onOpenChange={showColor}>
              <Popover.Trigger
                className="color-trigger"
                aria-label={"Change color for " + name}
              >
                <i
                  className="env-dot"
                  style={{ background: color ?? "var(--muted)" }}
                />
              </Popover.Trigger>
              <Popover.Portal container={overlays}>
                <Popover.Positioner
                  className="z-50"
                  side="bottom"
                  align="start"
                  sideOffset={4}
                  collisionPadding={10}
                >
                  <Popover.Popup
                    className="app-dialog color-popup"
                    aria-label={"Change color for " + name}
                  >
                    <EnvironmentColor
                      color={color}
                      change={(next) => changeColor(id, next)}
                      label={name}
                    />
                  </Popover.Popup>
                </Popover.Positioner>
              </Popover.Portal>
            </Popover.Root>
            <button
              className="scope-name"
              aria-pressed={id === selected}
              onClick={() => choose(id)}
            >
              <span className="truncate">{name}</span>
              {active === id && (
                <Check className="ml-auto" aria-label="Active" />
              )}
            </button>
          </ContextMenu.Trigger>
          <ContextMenu.Portal container={overlays}>
            <ContextMenu.Positioner className="z-50">
              <ContextMenu.Popup className="action-menu" finalFocus={false}>
                <ContextMenu.Item onClick={() => edit(id)}>
                  <Pencil />
                  Rename
                </ContextMenu.Item>
                <ContextMenu.Item onClick={() => showColor(true)}>
                  <Palette />
                  Change color
                </ContextMenu.Item>
                <ContextMenu.Item onClick={() => duplicate(env)}>
                  <Copy />
                  Duplicate
                </ContextMenu.Item>
                <ContextMenu.Item
                  className="destructive"
                  onClick={() => remove(env)}
                >
                  <Trash2 />
                  Delete
                </ContextMenu.Item>
              </ContextMenu.Popup>
            </ContextMenu.Positioner>
          </ContextMenu.Portal>
        </ContextMenu.Root>
      )}
      {canMove && (
        <button
          className="env-grip"
          aria-label={"Move environment " + name}
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
        >
          <GripVertical />
        </button>
      )}
    </div>
  );
}
export function EnvironmentList({
  items,
  reorder,
  ...actions
}: Actions & {
  items: DraftEnvironment[];
  reorder: (items: DraftEnvironment[]) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const horizontal = matchMedia("(max-width:620px)").matches;
  const ids = items.map((e) => e.id);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[
        horizontal ? restrictToHorizontalAxis : restrictToVerticalAxis,
        restrictToParentElement,
      ]}
      onDragEnd={({ active, over }) => {
        if (!over || active.id === over.id) return;
        const from = ids.indexOf(String(active.id)),
          to = ids.indexOf(String(over.id));
        if (from >= 0 && to >= 0) reorder(arrayMove(items, from, to));
      }}
    >
      <div className="environment-list">
        <SortableContext
          items={ids}
          strategy={
            horizontal
              ? horizontalListSortingStrategy
              : verticalListSortingStrategy
          }
        >
          {items.map((env) => (
            <Row
              key={env.id}
              env={env}
              {...actions}
              canMove={items.length > 1 && !actions.editing}
            />
          ))}
        </SortableContext>
      </div>
    </DndContext>
  );
}
