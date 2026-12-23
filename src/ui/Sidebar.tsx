import { FolderSort, FolderLevel, FolderNode } from "./FolderSort";
import { useState, type ReactNode } from "react";
import { Menu } from "@base-ui/react/menu";
import {
  ChevronDown,
  FolderOpen,
  FolderPlus,
  FolderInput,
  Layers,
  Plus,
  Search,
  Ellipsis,
  Pencil,
  Trash2,
  Save,
  X,
  Keyboard,
  FilePlus2,
} from "lucide-react";
import type { Req } from "../model";
import type { Project, Folder as ProjectFolder } from "../project";
type Action = [string, typeof Plus, () => void];
function Actions({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions: Action[];
}) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label={title} title={title}>
        {children}
      </Menu.Trigger>
      <Menu.Portal container={document.getElementById("overlays")}>
        <Menu.Positioner align="start" sideOffset={4} className="z-50">
          <Menu.Popup className="action-menu project-menu">
            {actions.map(([label, Icon, run]) => (
              <Menu.Item
                className={label.startsWith("Delete") ? "destructive" : ""}
                key={label}
                onClick={run}
              >
                <Icon />
                {label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
export function Sidebar({
  project,
  reorder,
  active,
  commands,
  filter,
  search,
  expanded,
  expand,
  add,
  select,
  manage,
}: {
  project: Project;
  reorder: (folders: ProjectFolder[]) => void;
  active: string;
  commands: Record<string, () => void>;
  filter: string;
  search: (value: string) => void;
  expanded: string[];
  expand: (ids: string[]) => void;
  add: (id: string) => void;
  select: (r: Req) => void;
  manage: (action: string, id: string) => void;
}) {
  const [searching, toggle] = useState(false);
  const query = filter.trim().toLowerCase();
  const children = Map.groupBy(project.folders, (f) => f.parentId);
  const requests = Map.groupBy(project.requests, (r) => r.folderId);
  function branch(
    folder: ProjectFolder,
    depth: number,
    matched: boolean,
  ): ReactNode {
    const { id, name } = folder;
    const all = matched || name.toLowerCase().includes(query);
    const list = (requests.get(id) ?? []).filter(
      (r) =>
        all ||
        [r.name, r.method, r.url].join(" ").toLowerCase().includes(query),
    );
    const shown = !!query || expanded.includes(id);
    const subfolders = children.get(id) ?? [];
    const nested = shown
      ? subfolders.map((f) => branch(f, depth + 1, all)).filter(Boolean)
      : [];
    if (!all && !list.length && !nested.length) return null;
    return (
      <FolderNode
        key={id}
        folder={folder}
        depth={depth}
        disabled={!!query || (children.get(folder.parentId)?.length ?? 0) < 2}
        shown={shown}
        toggle={() => {
          if (query) search("");
          expand(shown ? expanded.filter((x) => x !== id) : [...expanded, id]);
        }}
        actions={
          <>
            <button title={"New request in " + name} onClick={() => add(id)}>
              <Plus />
            </button>
            <Actions
              title={"Folder actions for " + name}
              actions={[
                ["New request", FilePlus2, () => add(id)],
                [
                  "New subfolder",
                  FolderPlus,
                  () => manage("New subfolder", id),
                ],
                ["Rename folder", Pencil, () => manage("Rename folder", id)],
                ["Move folder", FolderInput, () => manage("Move folder", id)],
                ["Delete folder", Trash2, () => manage("Delete folder", id)],
              ]}
            >
              <Ellipsis />
            </Actions>
          </>
        }
      >
        {shown && (
          <>
            {!!nested.length && (
              <FolderLevel items={subfolders}>{nested}</FolderLevel>
            )}
            {list.map((r) => (
              <button
                key={r.id}
                title={r.name + " · " + r.url}
                aria-current={r.id === active ? "true" : undefined}
                className={"item " + (r.id === active ? "selected" : "")}
                onClick={() => select(r)}
              >
                <b className={r.method}>{r.method}</b>
                <span className="truncate">{r.name}</span>
              </button>
            ))}
            {!nested.length && !list.length && (
              <button className="empty-folder" onClick={() => add(id)}>
                Add request
              </button>
            )}
          </>
        )}
      </FolderNode>
    );
  }
  const nodes = (children.get(null) ?? [])
    .map((f) => branch(f, 0, false))
    .filter(Boolean);
  return (
    <aside>
      <div className="project-bar">
        <Actions
          title="Project actions"
          actions={[
            ["New project", Plus, commands["New project"]],
            ["Open project", FolderOpen, commands["Open project"]],
            ["Rename project", Pencil, commands["Rename project"]],
            ["Save project", Save, commands["Save project"]],
          ]}
        >
          <Layers />
          <span className="truncate">{project.name}</span>
          <ChevronDown />
        </Actions>
        <button
          title="Filter requests"
          aria-pressed={searching}
          onClick={() => {
            toggle(!searching);
            search("");
          }}
        >
          <Search />
        </button>
        <button title="New folder" onClick={commands["New folder"]}>
          <FolderPlus />
        </button>
      </div>
      {searching && (
        <label className="tree-filter">
          <Search />
          <input
            autoFocus
            placeholder="Filter requests"
            value={filter}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                search("");
                toggle(false);
              }
            }}
          />
          <button
            title="Close filter"
            onClick={() => {
              search("");
              toggle(false);
            }}
          >
            <X />
          </button>
        </label>
      )}
      <div className="tree overflow-auto flex-1">
        {nodes.length ? (
          <FolderSort folders={project.folders} reorder={reorder}>
            <FolderLevel items={children.get(null) ?? []}>{nodes}</FolderLevel>
          </FolderSort>
        ) : query ? (
          <div className="empty-sidebar">
            No matches<button onClick={() => search("")}>Clear filter</button>
          </div>
        ) : (
          <button onClick={commands["New folder"]}>
            <Plus />
            Create folder
          </button>
        )}
      </div>
      <button className="bottom" onClick={commands["Keyboard shortcuts"]}>
        <Keyboard />
        Shortcuts
      </button>
    </aside>
  );
}
