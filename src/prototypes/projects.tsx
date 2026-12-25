import { useRename } from "../ui/InlineRename";
import { Menu } from "@base-ui/react/menu";
import {
  ArrowUpRight,
  ChevronDown,
  ChevronsUpDown,
  FolderPlus,
  Layers,
  Pencil,
  Plus,
  Search,
  X,
  Folders,
  ChevronsDownUp,
} from "lucide-react";
import { useState } from "react";
import { overlays } from "../ui/overlays";
import { example, newProject } from "../project";
import { set } from "../store";
import { demo } from "../model";
import "./projects.css";

const presets = [
  { id: "store", name: "Storefront API", color: "#ac94ff", groups: [] },
  {
    id: "identity",
    name: "Identity",
    color: "#56cfac",
    groups: ["Users", "Authentication"],
  },
  {
    id: "catalog",
    name: "Product catalog",
    color: "#edab66",
    groups: ["Products", "Categories", "Carts"],
  },
];
const params = new URLSearchParams(location.search);
const selected = params.get("project") ?? "store";
const current = presets.find((p) => p.id === selected);
export const initial = params.get("prototype") || "a";

function start() {
  const project = current
    ? {
        ...example,
        name: current.name,
        folders: example.folders.filter(
          (f) => !current.groups.length || current.groups.includes(f.id),
        ),
        requests: example.requests.filter(
          (r) =>
            !current.groups.length || current.groups.includes(r.folderId ?? ""),
        ),
      }
    : newProject("Untitled project");
  const active = project.requests[0]?.id ?? "";
  set({
    project,
    saved: project,
    active,
    answers:
      project.requests[0] === example.requests[0] ? { [active]: demo } : {},
  });
  if (!current) return "New project";
  return "";
}

export const initialDialog = start();
export function launch(id: string) {
  const url = new URL(location.href);
  url.searchParams.set("project", id);
  window.open(url, "_blank", "noopener");
}
export function changeVariant(value: string) {
  const url = new URL(location.href);
  url.searchParams.set("prototype", value);
  history.replaceState(null, "", url);
}

type Actions = Record<string, () => void>;
export function Selector({
  name,
  variant,
  commands,
}: {
  name: string;
  variant: string;
  commands: Actions;
}) {
  const [query, filter] = useState("");
  const input = useRename("project", "", name);
  if (input)
    return (
      <div className="lab-trigger lab-b editing-name">
        <i style={{ background: "var(--accent)" }} />
        {input}
      </div>
    );
  const other = presets.filter(
    (p) => p !== current && p.name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <Menu.Root
      onOpenChange={(open) => {
        if (!open) filter("");
      }}
    >
      <Menu.Trigger
        className={"lab-trigger lab-" + variant}
        aria-label={"Project · " + name}
      >
        {variant === "a" ? (
          <Layers />
        ) : variant === "b" ? (
          <i style={{ background: current?.color ?? "var(--accent)" }} />
        ) : (
          <Folders />
        )}
        <span className="truncate">{name}</span>
        {variant === "c" ? <ChevronsUpDown /> : <ChevronDown />}
      </Menu.Trigger>
      <Menu.Portal container={overlays}>
        <Menu.Positioner
          className="z-50"
          sideOffset={5}
          align={variant === "b" ? "start" : "center"}
        >
          <Menu.Popup className="action-menu project-menu lab-projects">
            <div className="lab-caption">Current window</div>
            <Menu.Item
              onClick={commands["Rename project"]}
              title="Rename project"
            >
              <i style={{ background: current?.color ?? "var(--accent)" }} />
              <span className="truncate">{name}</span>
              <Pencil className="ml-auto" />
            </Menu.Item>
            <Menu.Separator />
            <div className="lab-caption">Open in new window</div>
            {variant === "c" && (
              <label>
                <Search />
                <input
                  placeholder="Find a project"
                  value={query}
                  onChange={(e) => filter(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key.length === 1) e.stopPropagation();
                    if (e.key === "Enter" && other[0]) launch(other[0].id);
                  }}
                />
              </label>
            )}
            {other.map((p) => (
              <Menu.Item key={p.id} onClick={() => launch(p.id)}>
                <i style={{ background: p.color }} />
                {p.name}
                <ArrowUpRight className="ml-auto" />
              </Menu.Item>
            ))}
            {!other.length && <div className="lab-caption">No matches</div>}
            <Menu.Separator />
            <Menu.Item onClick={commands["New project"]}>
              <Plus />
              New project
              <ArrowUpRight className="ml-auto" />
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}

type ToolsProps = {
  variant: string;
  commands: Actions;
  filter: string;
  search: (v: string) => void;
  collapse: () => void;
};
export function Tools({
  variant,
  commands,
  filter,
  search,
  collapse,
}: ToolsProps) {
  const [show, toggle] = useState(false);
  const field = (
    <label>
      <Search />
      <input
        autoFocus={show}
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
      {(filter || show) && (
        <button
          aria-label="Clear filter"
          onClick={() => {
            search("");
            toggle(false);
          }}
        >
          <X />
        </button>
      )}
    </label>
  );
  return (
    <div className={"lab-tools lab-" + variant}>
      {variant === "a" ? (
        field
      ) : show || filter ? (
        field
      ) : (
        <>
          {variant === "b" && <strong>Requests</strong>}
          <button title="Filter requests" onClick={() => toggle(true)}>
            <Search />
          </button>
          <button title="Collapse folders" onClick={collapse}>
            <ChevronsDownUp />
          </button>
        </>
      )}
      <button title="New folder" onClick={commands["New folder"]}>
        <FolderPlus />
      </button>
      <button title="New request" onClick={commands["New request"]}>
        <Plus />
      </button>
    </div>
  );
}
export function Switcher({
  variant,
  choose,
}: {
  variant: string;
  choose: (v: string) => void;
}) {
  return (
    <div className="lab-switch" role="group" aria-label="Compare prototypes">
      <span>Prototype</span>
      {["a", "b", "c"].map((item, i) => (
        <button
          key={item}
          title={["Focus", "Explorer", "Tree"][i]}
          aria-pressed={variant === item}
          onClick={() => {
            choose(item);
            changeVariant(item);
          }}
        >
          {item.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
