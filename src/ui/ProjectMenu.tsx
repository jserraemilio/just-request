import { useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { Dialog } from "@base-ui/react/dialog";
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
  select: (project: RecentProject, separate: boolean) => void;
}) {
  const [items, setItems] = useState<RecentProject[]>([]);
  const [more, setMore] = useState(false);
  const [query, search] = useState("");
  const matches = items.filter((p) =>
    (p.name + " " + p.path).toLowerCase().includes(query.trim().toLowerCase()),
  );
  function row(p: RecentProject, full = false) {
    const Item = full ? "button" : Menu.Item;
    function run(separate: boolean) {
      setMore(false);
      select(p, separate);
    }
    const label = "Open " + p.name + " in new window";
    return (
      <div key={p.slot} className="recent-row">
        <Item title={p.path || p.name} onClick={() => run(false)}>
          <span className="truncate">
            {p.name}
            {p.path && <small className="truncate">{p.path}</small>}
          </span>
        </Item>
        <Item aria-label={label} title={label} onClick={() => run(true)}>
          <AppWindow />
        </Item>
      </div>
    );
  }
  return (
    <>
      <Menu.Root
        onOpenChange={(open) => {
          if (open) setItems(recentProjects().filter((p) => p.slot !== slot));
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
          <Menu.Positioner align="start" sideOffset={5} className="z-50">
            <Menu.Popup className="action-menu project-menu lab-projects project-list">
              <Menu.Item onClick={commands["New project"]}>
                <FolderPlus />
                New project
              </Menu.Item>
              <Menu.Item onClick={commands["Open project"]}>
                <FolderOpen />
                Open project…
              </Menu.Item>
              <Menu.Separator />
              <Menu.Item onClick={commands["Rename project"]}>
                <Pencil />
                Rename project
              </Menu.Item>
              <Menu.Item onClick={commands["Save project"]}>
                <Save />
                Save project
              </Menu.Item>
              {items.length > 0 && (
                <>
                  <Menu.Separator />
                  <div className="lab-caption">Recent projects</div>
                  {items.slice(0, 5).map((p) => row(p))}
                  {items.length > 5 && (
                    <Menu.Item
                      onClick={() => {
                        search("");
                        setMore(true);
                      }}
                    >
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
      <Dialog.Root open={more} onOpenChange={setMore}>
        <Dialog.Portal container={overlays}>
          <Dialog.Backdrop className="backdrop" />
          <Dialog.Popup className="app-dialog recent-dialog">
            <Dialog.Title>Recent projects</Dialog.Title>
            <Dialog.Close className="dialog-close" aria-label="Close">
              <X />
            </Dialog.Close>
            <label>
              <Search />
              <input
                autoFocus
                placeholder="Find by name or path"
                value={query}
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && matches.length) {
                    setMore(false);
                    select(matches[0], false);
                  }
                }}
              />
            </label>
            <div className="recent-results">
              {matches.map((p) => row(p, true))}
              {!matches.length && <p>No matching projects</p>}
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}
