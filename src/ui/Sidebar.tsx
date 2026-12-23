import { treeLevels } from "../tree";
import { TreeDrag, RequestNode, FolderNode } from "./TreeDrag";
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
import {
  folderTrail,
  type Project,
  type Folder as ProjectFolder,
} from "../project";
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
  commit,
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
  commit: (change: Partial<Project>, destination?: string) => void;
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
  const levels = treeLevels(project);
  const activeFolder = project.requests.find((r) => r.id === active)?.folderId;
  // Only the first collapsed ancestor is visible. Filtering expands all branches.
  const currentBranch =
    activeFolder && !query
      ? folderTrail(project.folders, activeFolder).find(
          (f) => !expanded.includes(f.id),
        )?.id
      : undefined;
  function rows(
    parent: string | null,
    depth: number,
    matched: boolean,
  ): ReactNode[] {
    return (levels.get(parent) ?? [])
      .map((entry) => {
        if (entry.kind === "folder") return branch(entry.value, depth, matched);
        const r = entry.value;
        if (
          !matched &&
          ![r.name, r.method, r.url].join(" ").toLowerCase().includes(query)
        )
          return null;
        return (
          <RequestNode
            key={"request:" + r.id}
            request={r}
            depth={depth}
            selected={r.id === active}
            select={select}
            disabled={!!query}
          />
        );
      })
      .filter(Boolean);
  }
  function branch(
    folder: ProjectFolder,
    depth: number,
    matched: boolean,
  ): ReactNode {
    const { id, name } = folder;
    const all = matched || name.toLowerCase().includes(query);
    const shown = !!query || expanded.includes(id);
    const nested = shown ? rows(id, depth + 1, all) : [];
    if (!all && !nested.length) return null;
    return (
      <FolderNode
        key={"folder:" + id}
        folder={folder}
        depth={depth}
        disabled={!!query}
        shown={shown}
        selected={id === currentBranch}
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
            {nested}
            {!nested.length && (
              <button className="empty-folder" onClick={() => add(id)}>
                Add request
              </button>
            )}
          </>
        )}
      </FolderNode>
    );
  }
  const nodes = rows(null, 0, false);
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
          <TreeDrag project={project} commit={commit}>
            {nodes}
          </TreeDrag>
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
