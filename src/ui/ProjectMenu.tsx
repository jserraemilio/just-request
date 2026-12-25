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
import { Button } from "./button";
import { ToggleSetting } from "./EditorSettings";
import type { Prefs } from "./Preferences";
import { overlays } from "./overlays";
import { recentProjects, type RecentProject } from "../projects";
import "./projectLayout.css";
import "./projectMenu.css";

export function ProjectMenu({
  slot,
  name,
  commands,
  preference = "ask",
  rememberChoice,
  select,
}: {
  slot: string;
  name: string;
  commands: Record<string, () => void>;
  preference?: Prefs["projectWindow"];
  rememberChoice: (choice: "same" | "new") => void;
  select: (project: RecentProject, separate: boolean) => void;
}) {
  const [items, setItems] = useState<RecentProject[]>([]);
  const [more, setMore] = useState(false);
  const [query, search] = useState("");
  const matches = items.filter((p) =>
    (p.name + " " + p.path).toLowerCase().includes(query.trim().toLowerCase()),
  );
  const [pending, ask] = useState<RecentProject | null>(null);
  const [remember, setRemember] = useState(false);
  function openRecent(project: RecentProject, separate = false) {
    setMore(false);
    if (!separate && preference === "ask") {
      setRemember(false);
      ask(project);
    } else select(project, separate || preference === "new");
  }
  function choose(separate: boolean) {
    if (!pending) return;
    if (remember) rememberChoice(separate ? "new" : "same");
    ask(null);
    select(pending, separate);
  }
  function row(p: RecentProject, full = false) {
    const Item = full ? "button" : Menu.Item;
    function run(separate: boolean) {
      openRecent(p, separate);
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
                    openRecent(matches[0]);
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
      {pending && (
        <Dialog.Root
          open
          onOpenChange={(open) => {
            if (!open) ask(null);
          }}
        >
          <Dialog.Portal container={overlays}>
            <Dialog.Backdrop className="backdrop" />
            <Dialog.Popup className="app-dialog project-choice">
              <Dialog.Title>Open project</Dialog.Title>
              <Dialog.Close className="dialog-close" aria-label="Close">
                <X />
              </Dialog.Close>
              <Dialog.Description>
                Where would you like to open <b>{pending.name}</b>?
              </Dialog.Description>
              <ToggleSetting
                label="Remember my choice"
                checked={remember}
                change={setRemember}
              />
              <div className="dialog-actions">
                <button onClick={() => choose(true)}>
                  <AppWindow />
                  New window
                </button>
                <Button className="primary" onClick={() => choose(false)}>
                  This window
                </Button>
              </div>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </>
  );
}
