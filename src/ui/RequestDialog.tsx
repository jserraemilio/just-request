import { Dialog } from "@base-ui/react/dialog";
import {
  FolderPlus,
  Pencil,
  FolderInput,
  Trash2,
  ChevronsRight,
  X,
} from "lucide-react";
import type { Req } from "../model";
import { Palette } from "./Palette";
import { Button } from "./button";
export function RequestDialog({
  modal,
  close,
  commands,
  items,
  select,
  r,
  groups,
  submit,
}: {
  modal: string;
  close: () => void;
  commands: Record<string, () => void>;
  items: Req[];
  select: (r: Req) => void;
  r: Req;
  groups: string[];
  submit: (name: string) => void;
}) {
  const palette = modal === "Commands",
    danger = modal === "Delete request",
    rename = modal === "Rename request",
    move = modal === "Move to collection",
    about = modal === "About";
  const Icon = danger
    ? Trash2
    : rename
      ? Pencil
      : move
        ? FolderInput
        : about
          ? ChevronsRight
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
            "app-dialog " + (palette ? "commands " : danger ? "danger " : "")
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
              select={select}
              close={close}
            />
          ) : about ? (
            <p>Version 0.1.0 · Built with Tauri and React</p>
          ) : (
            <form
              key={modal}
              onSubmit={(e) => {
                e.preventDefault();
                const name = String(
                  new FormData(e.currentTarget).get("name") ?? "",
                ).trim();
                if (name || danger) submit(name);
              }}
            >
              {danger ? (
                <p>
                  Remove <b>{r.name}</b> from {r.group}? This action can’t be
                  undone.
                </p>
              ) : (
                <>
                  <label htmlFor="request-name">
                    {rename ? "Request name" : "Collection name"}
                  </label>
                  <input
                    id="request-name"
                    required
                    pattern=".*\S.*"
                    autoFocus
                    name="name"
                    list={move ? "groups" : undefined}
                    placeholder={
                      rename
                        ? "Name your request"
                        : move
                          ? "Choose or create a collection"
                          : "e.g. Payments"
                    }
                    defaultValue={rename ? r.name : ""}
                    onFocus={(e) => e.target.select()}
                  />
                  {move && (
                    <datalist id="groups">
                      {groups.map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </datalist>
                  )}
                </>
              )}
              <div className="dialog-actions">
                <Dialog.Close>Cancel</Dialog.Close>
                <Button type="submit" className="primary">
                  {danger
                    ? "Delete request"
                    : rename
                      ? "Save changes"
                      : move
                        ? "Move request"
                        : "Create collection"}
                </Button>
              </div>
            </form>
          )}
          <Dialog.Close className="dialog-close" aria-label="Close">
            <X />
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
