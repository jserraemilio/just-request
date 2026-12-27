import { ContextMenu } from "@base-ui/react/context-menu";
import { overlays } from "./overlays";
import { VariableInput, VariableValue } from "./VariableValue";
import { useState } from "react";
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
  sortableKeyboardCoordinates,
  arrayMove,
} from "@dnd-kit/sortable";
import {
  restrictToVerticalAxis,
  restrictToParentElement,
} from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import { isTauri } from "@tauri-apps/api/core";
import {
  Lock,
  LockOpen,
  Eye,
  EyeOff,
  GripVertical,
  Trash2,
  Copy,
} from "lucide-react";
import type { Variable } from "../variables";

export type DraftVariable = Variable & { rowId: string };
export function draftVariable({
  name,
  value,
  secret,
}: Variable): DraftVariable {
  return { rowId: crypto.randomUUID(), name, value, secret };
}
const blank = () => draftVariable({ name: "", value: "" });

function VariableRow({
  row,
  index,
  reveal,
  credentials,
  change,
  remove,
  enabled,
}: {
  row: DraftVariable;
  index: number;
  reveal: boolean;
  credentials: Set<string>;
  change: (next: DraftVariable) => void;
  remove?: () => void;
  enabled: boolean;
}) {
  const secret = !!row.secret || credentials.has(row.name);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: row.rowId, disabled: !enabled });
  function toggleSecret() {
    if (
      row.secret &&
      row.value &&
      !window.confirm("Store this value in plain text in the project?")
    )
      return;
    change({ ...row, secret: !row.secret });
  }
  return (
    <ContextMenu.Root disabled={!remove}>
      <ContextMenu.Trigger
        ref={setNodeRef}
        className="variable-row"
        data-dragging={isDragging || undefined}
        data-required={(!!row.name && row.secret && !row.value) || undefined}
        style={{
          transform: CSS.Translate.toString(transform),
          transition: matchMedia("(prefers-reduced-motion: reduce)").matches
            ? "none"
            : transition,
        }}
      >
        {enabled ? (
          <button
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            className="variable-grip"
            aria-label={"Move variable " + (row.name || index + 1)}
          >
            <GripVertical />
          </button>
        ) : (
          <div />
        )}
        <VariableInput
          aria-label={"Variable name " + (index + 1)}
          placeholder="Add variable"
          spellCheck={false}
          autoComplete="off"
          value={row.name}
          onChange={(event) => change({ ...row, name: event.target.value })}
        />
        <VariableValue
          key={reveal && secret ? "secret" : "normal"}
          secret={secret}
          maskAll={!reveal}
          renderMenu={
            remove
              ? ({ copy, toggle, visible }) => (
                  <ContextMenu.Portal container={overlays}>
                    <ContextMenu.Positioner className="z-50">
                      <ContextMenu.Popup
                        className="action-menu"
                        finalFocus={false}
                      >
                        {toggle && (
                          <ContextMenu.Item onClick={toggle}>
                            {visible ? <EyeOff /> : <Eye />}
                            {visible ? "Hide" : "Show"}
                          </ContextMenu.Item>
                        )}
                        {copy && (
                          <ContextMenu.Item onClick={copy}>
                            <Copy />
                            Copy
                          </ContextMenu.Item>
                        )}
                        {(toggle || copy) && <ContextMenu.Separator />}
                        <ContextMenu.Item onClick={toggleSecret}>
                          {row.secret ? <LockOpen /> : <Lock />}
                          {row.secret ? "Make public" : "Make secret"}
                        </ContextMenu.Item>
                        <ContextMenu.Separator />
                        <ContextMenu.Item
                          className="destructive"
                          onClick={remove}
                        >
                          <Trash2 />
                          Delete
                        </ContextMenu.Item>
                      </ContextMenu.Popup>
                    </ContextMenu.Positioner>
                  </ContextMenu.Portal>
                )
              : undefined
          }
          aria-label={"Variable value " + (index + 1)}
          placeholder={row.secret && row.name ? "Required secret" : "Value"}
          spellCheck={false}
          autoComplete="off"
          value={row.value}
          onChange={(event) => change({ ...row, value: event.target.value })}
        />
        <button
          type="button"
          className="secret-toggle"
          aria-pressed={!!row.secret}
          aria-label={"Secret variable " + (row.name || index + 1)}
          title={
            row.secret
              ? "Make public · saves in plain text"
              : isTauri()
                ? "Mark as secret · encrypted locally"
                : "Mark as secret · memory only in web demo"
          }
          onClick={toggleSecret}
        >
          {row.secret ? <Lock /> : <LockOpen />}
        </button>
      </ContextMenu.Trigger>
    </ContextMenu.Root>
  );
}

export function VariableTable({
  initialTarget,
  rows,
  remove,
  update,
  reveal,
  credentials,
  toggle,
}: {
  initialTarget?: string;
  rows: DraftVariable[];
  remove: (row: DraftVariable) => void;
  update: (rows: DraftVariable[]) => void;
  reveal: boolean;
  credentials: Set<string>;
  toggle: (show: boolean) => void;
}) {
  // Use the unsaved trailing row until the user actually supplies a value.
  const [pending] = useState(() =>
    initialTarget && !rows.some((row) => row.name === initialTarget)
      ? draftVariable({
          name: initialTarget,
          value: "",
          secret: credentials.has(initialTarget) || undefined,
        })
      : undefined,
  );
  const [empty, setEmpty] = useState(() => pending ?? blank());
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const ids = rows.map((row) => row.rowId);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[restrictToVerticalAxis, restrictToParentElement]}
      onDragEnd={({ active, over }) => {
        if (!over || active.id === over.id) return;
        const from = ids.indexOf(String(active.id)),
          to = ids.indexOf(String(over.id));
        if (from >= 0 && to >= 0) update(arrayMove(rows, from, to));
      }}
    >
      {!isTauri() && (empty.secret || rows.some((r) => r.secret)) && (
        <p>
          Web demo · Secret values stay in memory and are cleared on reload.
        </p>
      )}
      <div className="variable-table">
        <div>
          <div />
          <span>Name</span>
          <span>Value</span>
          <button
            aria-label={reveal ? "Hide values" : "Show values"}
            title={reveal ? "Hide values" : "Show values"}
            onClick={() => toggle(!reveal)}
          >
            {reveal ? <EyeOff /> : <Eye />}
          </button>
        </div>
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          {[...rows, empty].map((row, index) => (
            <VariableRow
              key={row.rowId}
              row={row}
              index={index}
              reveal={reveal}
              credentials={credentials}
              enabled={row !== empty && rows.length > 1}
              change={(next) => {
                // Preserve the key (and focus) when the trailing input becomes a real row.
                if (row === empty) {
                  if (
                    !next.value &&
                    (!next.name || pending?.rowId === next.rowId)
                  )
                    return setEmpty(next);
                  setEmpty(blank());
                }
                const changed = rows.slice();
                changed[index] = next;
                update(changed);
              }}
              remove={row === empty ? undefined : () => remove(row)}
            />
          ))}
        </SortableContext>
      </div>
    </DndContext>
  );
}
