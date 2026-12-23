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
    const measure = () => setExtent(split ? el.clientWidth : el.clientHeight);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    setPreview(undefined);
    return () => observer.disconnect();
  }, [split]);

  // Keep both panels usable, even when the sidebar or settings take up space.
  const min = Math.min(split ? 300 : 140, Math.floor(extent * 0.4));
  const max = extent - min;
  const fallback = split
    ? extent / 2
    : compact
      ? Math.max(196, Math.min(290, innerHeight * 0.29))
      : innerWidth <= 720
        ? innerHeight * 0.3
        : Math.max(210, Math.min(350, innerHeight * 0.35));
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
