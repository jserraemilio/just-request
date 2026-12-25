import { Menu } from "@base-ui/react/menu";
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Ellipsis,
  FilePlus2,
  FolderPlus,
  LocateFixed,
  Search,
  X,
} from "lucide-react";
import { overlays } from "./overlays";
type ToolsProps = {
  variant: string;
  commands: Record<string, () => void>;
  filter: string;
  search: (value: string) => void;
  collapse: () => void;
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
