import { overlays } from "./overlays";
import { Dialog } from "@base-ui/react/dialog";
import { Save, X } from "lucide-react";
import { useRef, useState } from "react";
import type { Req } from "../model";
import { Button } from "./button";

type Props = {
  requests: Req[];
  saved: Map<string, Req>;
  cancel: () => void;
  discard: () => void;
  save: () => Promise<void>;
};

export function CloseTabsDialog({
  requests,
  saved,
  cancel,
  discard,
  save,
}: Props) {
  const [busy, setBusy] = useState(false);
  const safeFocus = useRef<HTMLButtonElement>(null);
  const count = requests.length;
  const hasNew = requests.some((r) => !saved.has(r.id));
  const hasEdits = requests.some((r) => saved.has(r.id));
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) cancel();
      }}
    >
      <Dialog.Portal container={overlays}>
        <Dialog.Backdrop className="backdrop" />
        <Dialog.Popup
          className="app-dialog close-tabs-dialog"
          initialFocus={safeFocus}
        >
          <span className="dialog-symbol">
            <Save />
          </span>
          <Dialog.Title>Save changes before closing?</Dialog.Title>
          <Dialog.Description>
            {hasNew && hasEdits
              ? "Discarding removes new requests and reverts edits to the last saved version."
              : hasNew
                ? count === 1
                  ? "Discarding will delete this new request."
                  : "Discarding will delete these new requests."
                : count === 1
                  ? "Discarding will restore the last saved version."
                  : "Discarding will restore the last saved version of each request."}
          </Dialog.Description>
          <ul aria-label="Unsaved requests">
            {requests.map((r) => (
              <li key={r.id}>
                <span className={r.method}>{r.method}</span>
                <b className="truncate" title={r.name}>
                  {r.name}
                </b>
                <small>{saved.has(r.id) ? "Modified" : "New"}</small>
              </li>
            ))}
          </ul>
          <div className="dialog-actions">
            <Dialog.Close ref={safeFocus} disabled={busy}>
              Cancel
            </Dialog.Close>
            <button className="discard" disabled={busy} onClick={discard}>
              {count === 1 ? "Discard" : "Discard all"}
            </button>
            <Button
              className="primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await save();
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Saving…" : count === 1 ? "Save" : "Save all"}
            </Button>
          </div>
          <Dialog.Close
            disabled={busy}
            className="dialog-close"
            aria-label="Close"
          >
            <X />
          </Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
