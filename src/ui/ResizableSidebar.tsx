import { ResizeHandle } from "./ResizeHandle";
import { useEffect, useState, type ReactNode } from "react";

type Props = {
  children: ReactNode;
  side?: "left" | "right";
  width?: number;
  onResize: (width?: number) => void;
};

export function ResizableSidebar({ children, side, width, onResize }: Props) {
  const [viewport, setViewport] = useState(() => window.innerWidth);
  const [preview, setPreview] = useState<number>();
  useEffect(() => {
    const update = () => setViewport(window.innerWidth);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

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

  return (
    <aside id="project-sidebar" style={{ width: size }}>
      {children}
      <ResizeHandle
        label="Resize sidebar"
        controls="project-sidebar"
        vertical
        reversed={side === "right"}
        min={min}
        max={max}
        size={size}
        preview={setPreview}
        commit={onResize}
      />
    </aside>
  );
}
