import { useRename } from "./InlineRename";
import { useState, useRef, useLayoutEffect } from "react";
import { Menu } from "@base-ui/react/menu";
import { ContextMenu } from "@base-ui/react/context-menu";
import {
  ChevronDown,
  FileUp,
  FileDown,
  Files,
  FolderPlus,
  FolderOpen,
  Save,
  Pencil,
  Search,
  X,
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
  select: (project: RecentProject) => void;
}) {
  const [items, setItems] = useState<RecentProject[]>([]);
  const [filtering, filter] = useState(false);
  const [query, search] = useState("");
  const [open, setOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (!filtering || !open) return;
    // The menu restores its highlighted item at the end of the opening click.
    const frame = requestAnimationFrame(() =>
      searchInput.current?.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [filtering, open]);
  const input = useRename("project", "", name);
  if (input)
    return <div className="lab-trigger lab-b editing-name">{input}</div>;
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
          highlightItemOnHover={!filtering}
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
                          ref={searchInput}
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
                <Menu.Separator />
                <Menu.Item onClick={commands["Export Project"]}>
                  <FileDown />
                  Export Project…
                </Menu.Item>
                <Menu.Item onClick={commands["Export All Projects"]}>
                  <Files />
                  Export All Projects…
                </Menu.Item>
                <Menu.Item onClick={commands.Import}>
                  <FileUp />
                  Import…
                </Menu.Item>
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
