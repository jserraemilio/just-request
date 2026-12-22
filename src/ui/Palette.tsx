import { Autocomplete } from "@base-ui/react/autocomplete";
import {
  Search,
  CornerDownLeft,
  Command,
  FileText,
  Plus,
  FolderPlus,
  Pencil,
  Copy,
  FolderInput,
  Trash2,
  SendHorizontal,
  FolderOpen,
  Save,
  PanelLeft,
  Columns2,
  Palette as Paint,
  Keyboard,
  Info,
  LayoutDashboard,
  ArrowLeftRight,
  ListX,
} from "lucide-react";
import type { Req } from "../model";
const icons: Record<string, typeof Command> = {
  "New request": Plus,
  "Previous request": ArrowLeftRight,
  "Close other tabs": ListX,
  "New collection": FolderPlus,
  "Rename request": Pencil,
  "Duplicate request": Copy,
  "Move to collection": FolderInput,
  "Delete request": Trash2,
  "Send request": SendHorizontal,
  "Save workspace": Save,
  "Open workspace": FolderOpen,
  "Toggle sidebar": PanelLeft,
  "Switch layout": Columns2,
  Appearance: Paint,
  "Keyboard shortcuts": Keyboard,
  "About Just Request": Info,
  "Switch to Studio": LayoutDashboard,
  "Switch to Workbench": LayoutDashboard,
};
export function Palette({
  commands,
  items,
  select,
  close,
}: {
  commands: Record<string, () => void>;
  items: Req[];
  select: (r: Req) => void;
  close: () => void;
}) {
  const options = [
    ...Object.entries(commands).map(([label, run]) => ({
      id: label,
      icon: icons[label] ?? Command,
      label,
      run: () => {
        close();
        run();
      },
    })),
    ...items.map((r) => ({
      id: r.id,
      icon: FileText,
      label: [r.method, r.group, "/", r.name].join(" "),
      run: () => select(r),
    })),
  ];
  return (
    <Autocomplete.Root
      inline
      open
      autoHighlight="always"
      items={options}
      itemToStringValue={(item) => item.label}
    >
      <Search className="search-icon" />{" "}
      <Autocomplete.Input
        className="command-input"
        autoFocus
        placeholder="Search commands and requests…"
      />
      <Autocomplete.Empty>No results</Autocomplete.Empty>
      <Autocomplete.List className="command-list">
        {(option) => (
          <Autocomplete.Item
            key={option.id}
            className="command-item"
            value={option}
            onClick={option.run}
          >
            <option.icon />
            <span className="truncate">{option.label}</span>
            <CornerDownLeft />
          </Autocomplete.Item>
        )}
      </Autocomplete.List>
      <div className="palette-help">
        <kbd>↑</kbd>
        <kbd>↓</kbd> Navigate <kbd>↵</kbd> Select
      </div>
    </Autocomplete.Root>
  );
}
