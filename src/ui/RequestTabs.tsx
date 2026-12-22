import { Plus, X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Req } from "../model";

export function RequestTabs({
  tabs,
  items,
  active,
  select,
  setTabs,
  add,
}: {
  tabs: Req["id"][];
  items: Req[];
  active: string;
  select: (item: Req) => void;
  setTabs: (tabs: Req["id"][]) => void;
  add: () => void;
}) {
  const current = useRef<HTMLDivElement>(null);
  useEffect(
    () =>
      current.current?.scrollIntoView({ block: "nearest", inline: "nearest" }),
    [active],
  );
  const byId = new Map(items.map((item) => [item.id, item]));
  const visible = tabs.map((id) => byId.get(id)).filter((x): x is Req => !!x);
  function close(item: Req, index: number) {
    const rest = visible.filter((x) => x !== item);
    setTabs(rest.map((x) => x.id));
    if (item.id === active) select(rest[Math.min(index, rest.length - 1)]);
  }
  return (
    <div className="request-tabs">
      {visible.map((x, index) => (
        <div
          key={x.id}
          ref={x.id === active ? current : null}
          className={x.id === active ? "current" : ""}
        >
          <button title={x.name} onClick={() => select(x)}>
            <b className={x.method}>{x.method}</b>
            <span className="truncate">{x.name}</span>
          </button>
          {visible.length > 1 && (
            <button
              aria-label={"Close " + x.name}
              onClick={() => close(x, index)}
            >
              <X />
            </button>
          )}
        </div>
      ))}
      <button title="New request" onClick={add}>
        <Plus />
      </button>
    </div>
  );
}
