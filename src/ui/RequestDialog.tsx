import { Dialog } from "@base-ui/react/dialog";
import {
  FolderPlus,
  Pencil,
  FolderInput,
  Trash2,
  ChevronsRight,
  X,
  Layers,
} from "lucide-react";
import { useState } from "react";
import { folderPath, folderTrail, type Project, type Folder } from "../project";
import type { Req } from "../model";
import { Palette } from "./Palette";
import { Button } from "./button";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectItem,
  SelectContent,
} from "./select";

type Props = {
  modal: string;
  close: () => void;
  commands: Record<string, () => void>;
  items: Req[];
  select: (r: Req) => void;
  r?: Req;
  project: Project;
  folder?: Folder;
  submit: (value: string) => void;
};

function Form({ modal, folder, r, project, submit }: Props) {
  const move = modal.startsWith("Move"),
    danger = modal.startsWith("Delete"),
    rename = modal.startsWith("Rename");
  const isFolder = modal.endsWith("folder"),
    isProject = modal.endsWith("project");
  const item = isProject ? project : isFolder ? folder : r;
  const label = isProject ? "Project" : isFolder ? "Folder" : "Request";
  const [value, setValue] = useState(
    rename
      ? (item?.name ?? "")
      : move
        ? ((isFolder ? folder?.parentId : r?.folderId) ?? "")
        : "",
  );
  const nonempty =
    isFolder &&
    danger &&
    folder &&
    (project.folders.some((f) => f.parentId === folder.id) ||
      project.requests.some((x) => x.folderId === folder.id));
  const destinations = move
    ? project.folders.filter(
        (f) =>
          !isFolder ||
          !folderTrail(project.folders, f.id).some((p) => p.id === folder?.id),
      )
    : [];
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!nonempty && (move || danger || value.trim()))
          submit(move ? value : value.trim());
      }}
    >
      {danger ? (
        <p>
          {nonempty ? (
            "Move the requests and subfolders out of this folder before deleting it."
          ) : (
            <>
              Delete <b>{item?.name}</b>? This action can’t be undone.
            </>
          )}
        </p>
      ) : move ? (
        <>
          <label>Destination folder</label>
          <Select
            value={value}
            onValueChange={(v) => {
              if (v !== null) setValue(v);
            }}
          >
            <SelectTrigger
              aria-label="Destination folder"
              className="folder-select"
            >
              <SelectValue>
                {value ? folderPath(project.folders, value) : project.name}
              </SelectValue>
            </SelectTrigger>
            <SelectContent
              alignItemWithTrigger={false}
              className="method-menu folder-options"
            >
              {isFolder && (
                <SelectItem value="">{project.name} (root)</SelectItem>
              )}
              {destinations.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {folderPath(project.folders, f.id)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </>
      ) : (
        <>
          {modal === "New subfolder" && folder && (
            <p className="mb-3">{folderPath(project.folders, folder.id)}</p>
          )}
          <label htmlFor="request-name">{label} name</label>
          <input
            id="request-name"
            required
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onFocus={(e) => e.target.select()}
            placeholder={
              isProject
                ? "e.g. Store API"
                : isFolder
                  ? "e.g. Payments"
                  : "Request name"
            }
          />
        </>
      )}
      <div className="dialog-actions">
        <Dialog.Close>{nonempty ? "Close" : "Cancel"}</Dialog.Close>
        {!nonempty && (
          <Button
            type="submit"
            className="primary"
            disabled={!move && !danger && !value.trim()}
          >
            {danger || move
              ? modal
              : rename
                ? "Save changes"
                : isProject
                  ? "Create project"
                  : "Create folder"}
          </Button>
        )}
      </div>
    </form>
  );
}
export function RequestDialog(props: Props) {
  const { modal, close, commands, items, select, project } = props;
  const palette = modal === "Commands",
    danger = modal.startsWith("Delete"),
    about = modal === "About";
  const Icon = danger
    ? Trash2
    : modal.startsWith("Rename")
      ? Pencil
      : modal.startsWith("Move")
        ? FolderInput
        : about
          ? ChevronsRight
          : modal === "New project"
            ? Layers
            : FolderPlus;
  return (
    <Dialog.Root
      open={!!modal}
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal container={document.getElementById("overlays")}>
        <Dialog.Backdrop className={"backdrop " + (palette ? "instant" : "")} />
        <Dialog.Popup
          className={
            "app-dialog " + (palette ? "commands" : danger ? "danger" : "")
          }
          aria-describedby={undefined}
        >
          {!palette && (
            <span className="dialog-symbol">
              <Icon />
            </span>
          )}
          <Dialog.Title className={palette ? "sr-only" : ""}>
            {about ? "Just Request" : modal}
          </Dialog.Title>
          {palette ? (
            <Palette
              commands={commands}
              items={items}
              folders={project.folders}
              select={select}
              close={close}
            />
          ) : about ? (
            <p>Version 0.1.0 · Built with Tauri and React</p>
          ) : (
            modal && <Form key={modal} {...props} />
          )}
          <Dialog.Close className="dialog-close" aria-label="Close">
            <X />
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
