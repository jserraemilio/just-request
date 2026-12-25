import { useRename } from "./InlineRename";
import { useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { ContextMenu } from "@base-ui/react/context-menu";
import {
  ChevronDown,
  FolderPlus,
  FolderOpen,
  Save,
  Pencil,
  Search,
  X,
  AppWindow,
  Ellipsis,
} from "lucide-react";
import { overlays } from "./overlays";
import { recentProjects, type RecentProject } from "../projects";
import "./projectLayout.css";
import "./projectMenu.css";

export function ProjectMenu({
  slot,
  name,
  commands,
  select,
}: {
  slot: string;
  name: string;
  commands: Record<string, () => void>;
  select: (project: RecentProject, separate?: boolean) => void;
}) {
  const [items, setItems] = useState<RecentProject[]>([]);
  const [filtering, filter] = useState(false);
  const [query, search] = useState("");
  const [open, setOpen] = useState(false);
  const input = useRename("project", "", name);
  if (input)
    return (
      <div className="lab-trigger lab-b editing-name">
        <i style={{ background: "var(--accent)" }} />
        {input}
      </div>
    );
  const matches = filtering
    ? items.filter((p) =>
        (p.name + " " + p.path)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      )
    : items.slice(0, 5);
  function toggleSearch() {
    search("");
    filter(!filtering);
  }
  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger className="contents">
        <Menu.Root
          open={open}
          onOpenChange={(next) => {
            if (next) {
              setItems(recentProjects().filter((p) => p.slot !== slot));
              filter(false);
              search("");
            }
            setOpen(next);
          }}
        >
          <Menu.Trigger
            aria-label="Project actions"
            title={name}
            className="lab-trigger lab-b"
          >
            <i style={{ background: "var(--accent)" }} />
            <span className="truncate">{name}</span>
            <ChevronDown />
          </Menu.Trigger>
          <Menu.Portal container={overlays}>
            <Menu.Positioner align="start" sideOffset={4} className="z-50">
              <Menu.Popup className="action-menu project-menu lab-projects project-list">
                <Menu.Item onClick={commands["New project"]}>
                  <FolderPlus />
                  New project
                </Menu.Item>
                <Menu.Item onClick={commands["Open project"]}>
                  <FolderOpen />
                  Open project…
                </Menu.Item>
                {items.length > 0 && (
                  <>
                    <Menu.Separator />
                    <div className="recent-heading">
                      {filtering ? (
                        <input
                          autoFocus
                          aria-label="Filter recent projects"
                          placeholder="Find by name or path"
                          value={query}
                          onChange={(e) => search(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "ArrowDown" || e.key === "Tab")
                              return;
                            e.stopPropagation();
                            if (e.key === "Escape") {
                              e.preventDefault();
                              toggleSearch();
                            }
                            if (
                              e.key === "Enter" &&
                              !e.nativeEvent.isComposing &&
                              matches[0]
                            ) {
                              e.preventDefault();
                              setOpen(false);
                              select(matches[0]);
                            }
                          }}
                        />
                      ) : (
                        "Recent projects"
                      )}
                      <Menu.Item
                        closeOnClick={false}
                        aria-label={
                          filtering ? "Close search" : "Search recent projects"
                        }
                        onClick={toggleSearch}
                      >
                        {filtering ? <X /> : <Search />}
                      </Menu.Item>
                    </div>
                    <div className="recent-results">
                      {matches.map((p) => (
                        <div key={p.slot} className="recent-row">
                          <Menu.Item
                            title={p.path || p.name}
                            onClick={() => select(p)}
                          >
                            <span className="truncate">
                              {p.name}
                              {p.path && (
                                <small className="truncate">{p.path}</small>
                              )}
                            </span>
                          </Menu.Item>
                          <Menu.Item
                            aria-label={"Open " + p.name + " in new window"}
                            title="Open in new window"
                            onClick={() => select(p, true)}
                          >
                            <AppWindow />
                          </Menu.Item>
                        </div>
                      ))}
                      {!matches.length && <p>No matching projects</p>}
                    </div>
                    {!filtering && items.length > 5 && (
                      <Menu.Item closeOnClick={false} onClick={toggleSearch}>
                        <Ellipsis />
                        More…
                      </Menu.Item>
                    )}
                  </>
                )}
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </ContextMenu.Trigger>
      <ContextMenu.Portal container={overlays}>
        <ContextMenu.Positioner className="z-50" sideOffset={3}>
          <ContextMenu.Popup className="action-menu project-menu project-context">
            <ContextMenu.Item onClick={commands["Rename project"]}>
              <Pencil />
              Rename project
            </ContextMenu.Item>
            <ContextMenu.Item onClick={commands["Save all"]}>
              <Save />
              Save all{" "}
              <kbd aria-hidden="true" className="ml-auto">
                Ctrl ⇧ S
              </kbd>
            </ContextMenu.Item>
          </ContextMenu.Popup>
        </ContextMenu.Positioner>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
