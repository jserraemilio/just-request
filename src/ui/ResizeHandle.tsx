import { useRef } from "react";

type Props = {
  label: string;
  controls: string;
  vertical: boolean;
  reversed?: boolean;
  size: number;
  min: number;
  max: number;
  preview: (size?: number) => void;
  commit: (size?: number) => void;
};

export function ResizeHandle({
  label,
  controls,
  vertical,
  reversed,
  size,
  min,
  max,
  preview,
  commit,
}: Props) {
  const drag = useRef<{ origin: number; size: number; id: number } | null>(
    null,
  );
  const direction = reversed ? -1 : 1;
  const coordinate = (e: React.PointerEvent) =>
    vertical ? e.clientX : e.clientY;
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  function offset(e: React.PointerEvent) {
    const start = drag.current;
    if (!start || start.id !== e.pointerId) return;
    return clamp(start.size + direction * (coordinate(e) - start.origin));
  }
  return (
    <div
      className="resize-handle"
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-controls={controls}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={size}
      aria-valuetext={size + " px"}
      title="Drag to resize · Double-click to reset"
      onDoubleClick={() => commit(undefined)}
      onPointerDown={(e) => {
        if (e.button !== 0 || !e.isPrimary) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { origin: coordinate(e), size, id: e.pointerId };
      }}
      onPointerMove={(e) => {
        const next = offset(e);
        if (next !== undefined) preview(next);
      }}
      onPointerUp={(e) => {
        const next = offset(e);
        if (next !== undefined && next !== drag.current?.size) commit(next);
      }}
      onLostPointerCapture={() => {
        drag.current = null;
        preview(undefined);
      }}
      onKeyDown={(e) => {
        const step = direction * (e.shiftKey ? 40 : 8);
        const keys: Record<string, number> = {
          [vertical ? "ArrowLeft" : "ArrowUp"]: size - step,
          [vertical ? "ArrowRight" : "ArrowDown"]: size + step,
          Home: min,
          End: max,
        };
        if (Object.hasOwn(keys, e.key)) {
          e.preventDefault();
          commit(clamp(keys[e.key]));
        }
      }}
    />
  );
}
