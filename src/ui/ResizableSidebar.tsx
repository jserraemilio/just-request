import { useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  side?: "left" | "right";
  width?: number;
  onResize: (width?: number) => void;
};

export function ResizableSidebar({ children, side, width, onResize }: Props) {
  const [viewport, setViewport] = useState(() => window.innerWidth);
  const [preview, setPreview] = useState<number>();
  const drag = useRef<{ x: number; width: number; id: number } | null>(null);
  useEffect(() => {
    const update = () => setViewport(window.innerWidth);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const direction = side === "right" ? -1 : 1;
  const overlay = viewport <= 720;
  const min = 200;
  const max = Math.max(
    min,
    Math.min(480, overlay ? viewport - 48 : Math.floor(viewport * 0.4)),
  );
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  // A narrower window must not overwrite the user's preferred size.
  const fallback = overlay
    ? 254
    : viewport <= 950
      ? 210
      : viewport <= 1100
        ? 222
        : 252;
  const size = clamp(preview ?? width ?? fallback);
  function offset(x: number) {
    const start = drag.current!;
    return clamp(start.width + direction * (x - start.x));
  }

  return (
    <aside id="project-sidebar" style={{ width: size }}>
      {children}
      <div
        className="sidebar-grip"
        role="separator"
        tabIndex={0}
        aria-label="Resize sidebar"
        aria-orientation="vertical"
        aria-controls="project-sidebar"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={size}
        aria-valuetext={size + " px"}
        title="Drag to resize · Double-click to reset"
        onDoubleClick={() => onResize(undefined)}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, width: size, id: e.pointerId };
        }}
        onPointerMove={(e) => {
          if (drag.current?.id === e.pointerId) setPreview(offset(e.clientX));
        }}
        onPointerUp={(e) => {
          if (drag.current?.id !== e.pointerId) return;
          const next = offset(e.clientX);
          if (next !== drag.current.width) onResize(next);
        }}
        onLostPointerCapture={() => {
          drag.current = null;
          setPreview(undefined);
        }}
        onKeyDown={(e) => {
          const step = direction * (e.shiftKey ? 40 : 8);
          const keys: Record<string, number> = {
            ArrowLeft: size - step,
            ArrowRight: size + step,
            Home: min,
            End: max,
          };
          if (Object.hasOwn(keys, e.key)) {
            e.preventDefault();
            onResize(clamp(keys[e.key]));
          }
        }}
      />
    </aside>
  );
}
