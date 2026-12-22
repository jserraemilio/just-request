import { Menu } from "@base-ui/react/menu";
import { Copy, Ellipsis, FolderInput, Pencil, Trash2 } from "lucide-react";
export function RequestActions({
  commands,
}: {
  commands: Record<string, () => void>;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger aria-label="Request actions" title="Request actions">
        <Ellipsis />
      </Menu.Trigger>
      <Menu.Portal container={document.getElementById("overlays")}>
        <Menu.Positioner align="end" sideOffset={5} className="z-50">
          <Menu.Popup className="action-menu">
            {[
              { label: "Rename request", icon: Pencil },
              { label: "Duplicate request", icon: Copy },
              { label: "Move to collection", icon: FolderInput },
              { label: "Delete request", icon: Trash2 },
            ].map(({ label, icon: Icon }) => (
              <Menu.Item key={label} onClick={commands[label]}>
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
