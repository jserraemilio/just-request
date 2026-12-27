import { VariableValue } from "./VariableValue";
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
import { Lock, LockOpen, Eye, EyeOff, GripVertical, X } from "lucide-react";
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
  return (
    <div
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
      <input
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
        onClick={() => {
          if (
            row.secret &&
            row.value &&
            !window.confirm("Store this value in plain text in the project?")
          )
            return;
          change({ ...row, secret: !row.secret });
        }}
      >
        {row.secret ? <Lock /> : <LockOpen />}
      </button>
      {remove && (
        <button aria-label={"Remove variable " + row.name} onClick={remove}>
          <X />
        </button>
      )}
    </div>
  );
}

export function VariableTable({
  rows,
  remove,
  update,
  reveal,
  credentials,
  toggle,
}: {
  rows: DraftVariable[];
  remove: (row: DraftVariable) => void;
  update: (rows: DraftVariable[]) => void;
  reveal: boolean;
  credentials: Set<string>;
  toggle: (show: boolean) => void;
}) {
  const [empty, setEmpty] = useState(blank);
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
          <div />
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
                  if (!next.name && !next.value) return setEmpty(next);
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
