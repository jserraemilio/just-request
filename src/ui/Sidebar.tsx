import type { Req } from "../model";
import {
  Layers,
  FolderOpen,
  FolderPlus,
  Plus,
  Search,
  ChevronRight,
  Folder,
  Keyboard,
} from "lucide-react";
export function Sidebar({
  path,
  commands,
  filter,
  search,
  groups,
  items,
  expanded,
  expand,
  add,
  select,
  r,
}: {
  path: string;
  commands: Record<string, () => void>;
  filter: string;
  search: (value: string) => void;
  groups: string[];
  items: Req[];
  expanded: string[];
  expand: (value: string[]) => void;
  add: () => void;
  select: (r: Req) => void;
  r: Req;
}) {
  return (
    <aside>
      <button
        className="workspace"
        onClick={commands["Open workspace"]}
        title={path || "Open workspace"}
      >
        <span className="workspace-icon">
          <Layers />
        </span>
        {path ? path.split(/[\\/]/).pop() : "My Workspace"}
        <FolderOpen />
      </button>
      <div className="sidebar-heading">
        Collections
        <button title="New collection" onClick={commands["New collection"]}>
          <FolderPlus />
        </button>
        <button title="New request" onClick={() => add()}>
          <Plus />
        </button>
      </div>
      <label>
        <Search />
        <input
          placeholder="Filter requests"
          value={filter}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <div className="overflow-auto flex-1">
        {filter &&
          !items.some((x) =>
            (x.group + x.name + x.method + x.url)
              .toLowerCase()
              .includes(filter.toLowerCase()),
          ) && (
            <div className="empty-sidebar">
              No requests found
              <button onClick={() => search("")}>Clear filter</button>
            </div>
          )}
        {groups.map((g) => {
          const list = items.filter(
            (x) =>
              x.group === g &&
              (g + x.name + x.method + x.url)
                .toLowerCase()
                .includes(filter.toLowerCase()),
          );
          const visible = filter || expanded.includes(g);
          return (
            !!list.length && (
              <div key={g}>
                <button
                  className="groupRow"
                  onClick={() =>
                    expand(
                      visible
                        ? expanded.filter((x) => x !== g)
                        : [...expanded, g],
                    )
                  }
                >
                  <ChevronRight
                    style={{ transform: visible ? "rotate(90deg)" : "" }}
                  />
                  <Folder />
                  <span className="truncate" title={g}>
                    {g}
                  </span>
                  <small>{list.length}</small>
                </button>
                {visible &&
                  list.map((x) => (
                    <button
                      key={x.id}
                      className={"item " + (r === x ? "selected" : "")}
                      onClick={() => select(x)}
                    >
                      <b className={x.method}>{x.method}</b>
                      <span className="truncate">{x.name}</span>
                    </button>
                  ))}
              </div>
            )
          );
        })}
      </div>
      <button className="bottom" onClick={commands["Keyboard shortcuts"]}>
        <Keyboard />
        Shortcuts
      </button>
    </aside>
  );
}
