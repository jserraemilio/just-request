import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ResizeHandle } from "./ResizeHandle";

type Props = {
  children: [ReactNode, ReactNode];
  split: boolean;
  compact?: boolean;
  preferred?: number;
  onResize: (size?: number) => void;
};

export function RequestPanes({
  children,
  split,
  compact,
  preferred,
  onResize,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<number>();
  const [extent, setExtent] = useState(0);
  useLayoutEffect(() => {
    const el = container.current!;
    const measure = () => {
      const dimension = split ? "clientWidth" : "clientHeight";
      const divider = el.querySelector<HTMLElement>(".resize-handle")!;
      setExtent(Math.max(0, el[dimension] - divider[dimension]));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    setPreview(undefined);
    return () => observer.disconnect();
  }, [split]);

  // Keep both panels usable, even when the sidebar or settings take up space.
  const min = Math.min(split ? 300 : 200, Math.floor(extent * 0.48));
  const max = extent - Math.min(split ? 300 : 140, Math.floor(extent * 0.48));
  const fallback = split
    ? extent / 2
    : compact
      ? Math.max(220, Math.min(320, innerHeight * 0.29 + 44))
      : innerWidth <= 720
        ? innerHeight * 0.3 + 32
        : Math.max(240, Math.min(390, innerHeight * 0.35 + 44));
  const size = Math.min(
    max,
    Math.max(min, Math.round(preview ?? preferred ?? fallback)),
  );
  return (
    <div
      ref={container}
      className={split ? "panes split" : "panes"}
      style={{ "--request-size": size + "px" } as React.CSSProperties}
    >
      {children[0]}
      <ResizeHandle
        key={String(split)}
        label="Resize request and response"
        controls="request-panel"
        vertical={split}
        min={min}
        max={max}
        size={size}
        preview={setPreview}
        commit={onResize}
      />
      {children[1]}
    </div>
  );
}
