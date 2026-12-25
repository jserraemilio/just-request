import { Menu } from "@base-ui/react/menu";
import {
  ChevronsDownUp,
  ChevronsUpDown,
  ChevronsRight,
  Ellipsis,
  FilePlus2,
  FolderPlus,
  LocateFixed,
  Search,
  X,
} from "lucide-react";
import type { ComponentProps } from "react";
import { set, useProject } from "../store";
import { overlays } from "../ui/overlays";
import {
  Selector as ProjectPicker,
  changeVariant,
  type Tools as OriginalTools,
  type Switcher as OriginalSwitcher,
} from "./projects";
import "./headers.css";
export { initial, initialDialog, launch } from "./projects";

// Only the second round of prototypes loads these in-memory environments.
const { project } = useProject.getState();
const preview = {
  ...project,
  bindings: {
    variables: project.bindings?.variables ?? [],
    environments: ["Local", "Staging", "Production"].map((name, i) => ({
      id: name.toLowerCase(),
      name,
      variables: [
        {
          name: "baseUrl",
          value: [
            "http://localhost:3000",
            "https://staging.example.com",
            "https://api.example.com",
          ][i],
        },
      ],
    })),
  },
};
set({ project: preview, saved: preview });
export const initialEnvironment = "local";

export function Selector({
  variant,
  ...props
}: ComponentProps<typeof ProjectPicker>) {
  return (
    <>
      <ProjectPicker {...props} variant="b" />
      <div className="lab-brand" data-layout={variant}>
        <ChevronsRight
          className="app-logo"
          role="img"
          aria-label="Just Request"
        />
        {variant !== "d" && <span>Just Request</span>}
      </div>
    </>
  );
}

type ToolsProps = ComponentProps<typeof OriginalTools> & {
  expandAll: () => void;
  revealActive?: () => void;
};
export function Tools({
  commands,
  filter,
  search,
  collapse,
  expandAll,
  revealActive,
}: ToolsProps) {
  function run(action: () => void) {
    search("");
    action();
  }
  function locate() {
    if (!revealActive) return;
    run(revealActive);
    requestAnimationFrame(() => {
      const row = document.querySelector<HTMLButtonElement>(
        ".tree .item[aria-current]",
      );
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest" });
    });
  }
  return (
    <div className="lab-tools lab-filter">
      <label>
        <Search />
        <input
          placeholder="Filter requests"
          value={filter}
          onChange={(event) => search(event.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") search("");
          }}
        />
        {filter && (
          <button aria-label="Clear filter" onClick={() => search("")}>
            <X />
          </button>
        )}
      </label>
      <Menu.Root>
        <Menu.Trigger aria-label="Sidebar actions">
          <Ellipsis />
        </Menu.Trigger>
        <Menu.Portal container={overlays}>
          <Menu.Positioner align="end" sideOffset={5} className="z-50">
            <Menu.Popup className="action-menu project-menu lab-tree-menu">
              <Menu.Item onClick={() => run(commands["New request"])}>
                <FilePlus2 />
                New request
              </Menu.Item>
              <Menu.Item onClick={() => run(commands["New folder"])}>
                <FolderPlus />
                New folder
              </Menu.Item>
              <Menu.Separator />
              <Menu.Item onClick={() => run(expandAll)}>
                <ChevronsUpDown />
                Expand all folders
              </Menu.Item>
              <Menu.Item onClick={() => run(collapse)}>
                <ChevronsDownUp />
                Collapse all folders
              </Menu.Item>
              <Menu.Item disabled={!revealActive} onClick={locate}>
                <LocateFixed />
                Reveal active request
              </Menu.Item>
            </Menu.Popup>
          </Menu.Positioner>
        </Menu.Portal>
      </Menu.Root>
    </div>
  );
}

export function Switcher({
  variant,
  choose,
}: ComponentProps<typeof OriginalSwitcher>) {
  return (
    <div className="lab-switch" role="group" aria-label="Compare prototypes">
      <span>Prototype</span>
      {["d", "e", "f"].map((id, i) => (
        <button
          key={id}
          title={["Mark", "Signature", "Capsule"][i]}
          aria-pressed={variant === id}
          onClick={() => {
            choose(id);
            changeVariant(id);
          }}
        >
          {id.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
