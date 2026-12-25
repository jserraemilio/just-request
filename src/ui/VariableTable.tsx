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
import { Eye, EyeOff, GripVertical, X } from "lucide-react";
import type { Variable } from "../variables";

export type DraftVariable = Variable & { rowId: string };
export function draftVariable({ name, value }: Variable): DraftVariable {
  return { rowId: crypto.randomUUID(), name, value };
}
const blank = () => draftVariable({ name: "", value: "" });

function VariableRow({
  row,
  index,
  reveal,
  change,
  remove,
  enabled,
}: {
  row: DraftVariable;
  index: number;
  reveal: boolean;
  change: (next: DraftVariable) => void;
  remove?: () => void;
  enabled: boolean;
}) {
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
      {(["name", "value"] as const).map((field) => (
        <input
          key={field}
          aria-label={"Variable " + field + " " + (index + 1)}
          placeholder={field === "name" ? "Add variable" : "Value"}
          spellCheck={false}
          autoComplete="off"
          className={field === "value" && !reveal ? "masked" : ""}
          value={row[field]}
          onChange={(event) => change({ ...row, [field]: event.target.value })}
        />
      ))}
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
  update,
  reveal,
  toggle,
}: {
  rows: DraftVariable[];
  update: (rows: DraftVariable[]) => void;
  reveal: boolean;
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
              enabled={row !== empty && rows.length > 1}
              change={(next) => {
                // Preserve the key (and focus) when the trailing input becomes a real row.
                if (row === empty) setEmpty(blank());
                const changed = rows.slice();
                changed[index] = next;
                update(changed);
              }}
              remove={
                row === empty
                  ? undefined
                  : () => update(rows.filter((v) => v !== row))
              }
            />
          ))}
        </SortableContext>
      </div>
    </DndContext>
  );
}
