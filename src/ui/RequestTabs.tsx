import { Plus, X } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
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
  useLayoutEffect(() => {
    const node = current.current;
    if (!node) return;
    const strip = node.parentElement!;
    function reveal() {
      node?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [active, visible.length]);
  return (
    <div className="request-tabs" role="group" aria-label="Recent requests">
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
      <button title="New request" onClick={add}>
        <Plus />
      </button>
    </div>
  );
}
