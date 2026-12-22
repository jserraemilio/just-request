import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import type { Req } from "../model";

export function RequestTabs({
  visible,
  active,
  select,
  close,
  add,
  rename,
}: {
  visible: Req[];
  active: string;
  select: (r: Req) => void;
  close: (r: Req) => void;
  add: () => void;
  rename: () => void;
}) {
  const current = useRef<HTMLDivElement>(null);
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
    current.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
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
        <div className="request-tabs" ref={track}>
          {visible.map((x) => {
            const selected = x.id === active;
            const title =
              [x.group, x.name].join(" / ") + "\n" + x.method + " " + x.url;
            return (
              <div
                key={x.id}
                ref={selected ? current : null}
                className={selected ? "current" : ""}
                onMouseDown={(e) => {
                  if (e.button === 1) e.preventDefault();
                }}
                onAuxClick={(e) => {
                  if (e.button === 1 && visible.length > 1) close(x);
                }}
              >
                <button
                  title={title}
                  aria-pressed={selected}
                  onClick={() => select(x)}
                  onDoubleClick={rename}
                >
                  <b className={x.method}>{x.method}</b>
                  <span className="truncate">{x.name}</span>
                </button>
                {visible.length > 1 && (
                  <button
                    aria-label={"Close " + x.name}
                    title="Close tab"
                    onClick={() => close(x)}
                  >
                    <X />
                  </button>
                )}
              </div>
            );
          })}
        </div>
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
