import { sidebarMethod } from "./sidebarMethod";
import { ResizableSidebar } from "./ResizableSidebar";
import { overlays } from "./overlays";
import { treeLevels } from "../tree";
import { TreeDrag, RequestNode, FolderNode } from "./TreeDrag";
import { RenameContext } from "./InlineRename";
import { useContext, useState, type ReactNode } from "react";
import { ContextMenu } from "@base-ui/react/context-menu";
import { toast } from "sonner";
import { Menu } from "@base-ui/react/menu";
import {
  Copy,
  Link,
  SendHorizontal,
  PanelTop,
  FolderPlus,
  FolderInput,
  Plus,
  Ellipsis,
  Pencil,
  Trash2,
  FilePlus2,
} from "lucide-react";
import type { Req } from "../model";
import {
  folderTrail,
  type Project,
  type Folder as ProjectFolder,
} from "../project";
const requestActions = [
  { label: "Rename request", icon: Pencil },
  { label: "Duplicate request", icon: Copy },
  { label: "Move request", icon: FolderInput },
  { label: "Delete request", icon: Trash2 },
];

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
      <Menu.Portal container={overlays}>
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
  toolbar,
  footer,
  side,
  width,
  onResize,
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
  requestCommands,
}: {
  toolbar: ReactNode;
  footer?: ReactNode;
  side?: "left" | "right";
  width?: number;
  onResize: (width?: number) => void;
  project: Project;
  commit: (change: Partial<Project>, destination?: string) => void;
  active: string;
  commands: Record<string, () => void>;
  filter: string;
  search: (value: string) => void;
  expanded: string[];
  expand: (ids: string[]) => void;
  add: (id: string | null) => void;
  select: (r: Req) => void;
  requestCommands: (item: Req) => Record<string, () => void>;
  manage: (action: string, id: string | null) => void;
}) {
  function folderActions(id: string): Action[] {
    return [
      ["New request", FilePlus2, () => add(id)],
      ["New subfolder", FolderPlus, () => manage("New subfolder", id)],
      ["Rename folder", Pencil, () => manage("Rename folder", id)],
      ["Move folder", FolderInput, () => manage("Move folder", id)],
      ["Delete folder", Trash2, () => manage("Delete folder", id)],
    ];
  }
  const [context, setContext] = useState<{
    kind: "request" | "folder" | "root";
    id: string;
  } | null>(null);
  function contextActions(): Action[] {
    if (!context) return [];
    if (context.kind === "root")
      return [
        ["New request", FilePlus2, () => add(null)],
        ["New folder", FolderPlus, () => manage("New folder", null)],
      ];
    if (context.kind === "folder") return folderActions(context.id);
    const item = project.requests.find((r) => r.id === context.id);
    if (!item) return [];
    const commands = requestCommands(item);
    return [
      ["Open request", PanelTop, () => select(item)],
      ["Send request", SendHorizontal, commands["Send request"]],
      [
        "Copy URL",
        Link,
        async () => {
          try {
            await navigator.clipboard.writeText(item.url);
            toast.success("URL copied");
          } catch {
            toast.error("Could not copy URL");
          }
        },
      ],
      ...requestActions.map(({ label, icon }): Action => [
        label,
        icon,
        commands[label],
      ]),
    ];
  }

  const query = filter.trim().toLowerCase();
  const levels = treeLevels(project);
  const draft = useContext(RenameContext)?.target;
  // Draft rows only exist in the rendered tree, never in the saved project.
  if (draft?.kind === "folder" && draft.createIn !== undefined) {
    const parentId = draft.createIn;
    levels.set(parentId, [
      ...(levels.get(parentId) ?? []),
      { kind: "folder", value: { id: draft.id, parentId, name: "" } },
    ]);
  }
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
          ![r.name, r.method, sidebarMethod(r.method), r.url]
            .join(" ")
            .toLowerCase()
            .includes(query)
        )
          return null;
        return (
          <RequestNode
            key={"request:" + r.id}
            request={r}
            depth={depth}
            selected={r.id === active}
            contextTarget={context?.kind === "request" && context.id === r.id}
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
        disabled={!!query || !name}
        shown={shown}
        selected={id === currentBranch}
        contextTarget={context?.kind === "folder" && context.id === id}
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
              actions={folderActions(id)}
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
    <ResizableSidebar side={side} width={width} onResize={onResize}>
      {toolbar}
      <ContextMenu.Root
        onOpenChangeComplete={(open) => {
          if (!open) setContext(null);
        }}
        onOpenChange={(open, details) => {
          if (!open) return;
          const el = details.event.target;
          const row =
            el instanceof Element
              ? el.closest<HTMLElement>("[data-request-id],[data-folder-id]")
              : null;
          if (row?.dataset.requestId)
            setContext({ kind: "request", id: row.dataset.requestId });
          else if (row?.dataset.folderId)
            setContext({ kind: "folder", id: row.dataset.folderId });
          else setContext({ kind: "root", id: "" });
        }}
      >
        <ContextMenu.Trigger className="tree overflow-auto flex-1">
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
        </ContextMenu.Trigger>
        <ContextMenu.Portal container={overlays}>
          <ContextMenu.Positioner className="z-50" sideOffset={3}>
            <ContextMenu.Popup className="action-menu tree-menu">
              {contextActions().map(([label, Icon, run]) => (
                <ContextMenu.Item
                  key={label}
                  className={
                    label.startsWith("Delete") ? "destructive" : undefined
                  }
                  onClick={run}
                  data-divider={
                    label.startsWith("Rename") ||
                    label.startsWith("Delete") ||
                    undefined
                  }
                >
                  <Icon />
                  {label}
                </ContextMenu.Item>
              ))}
            </ContextMenu.Popup>
          </ContextMenu.Positioner>
        </ContextMenu.Portal>
      </ContextMenu.Root>
      {footer}
    </ResizableSidebar>
  );
}
