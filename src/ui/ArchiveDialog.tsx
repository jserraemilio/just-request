import { Dialog } from "@base-ui/react/dialog";
import { useState } from "react";
import { FileUp, FileDown, LoaderCircle, X } from "lucide-react";
import { toast } from "sonner";
import { overlays } from "./overlays";
import { ToggleSetting } from "./EditorSettings";
import { desktop } from "../store";
import type { Session } from "../session";
import type { Settings } from "../archive/archive";
import { encrypted, limit } from "../archive/format";
import { exportFile, install, readFile } from "../archive/files";
import "./archive.css";

export type Operation = "Export Project" | "Export All Projects" | "Import";
type Props = {
  action: Operation;
  current: Session;
  settings: Settings;
  close: () => void;
  flush: () => Promise<boolean>;
  loaded: (s: Session, settings?: Settings) => void;
};
export function ArchiveDialog({
  action,
  current,
  settings,
  close,
  flush,
  loaded,
}: Props) {
  const importing = action === "Import",
    all = action === "Export All Projects";
  const [secrets, setSecrets] = useState(true),
    [session, setSession] = useState(true),
    [preferences, setPreferences] = useState(all);
  const [password, setPassword] = useState(""),
    [repeat, setRepeat] = useState("");
  const [file, setFile] = useState<File>(),
    [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [preview, setPreview] =
    useState<Awaited<ReturnType<typeof readFile>>>();
  async function run() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (importing) {
        if (!file) return;
        if (!preview) {
          const result = await readFile(file, password);
          setPreview(result);
          setPreferences(!!result.settings);
          setPassword("");
          return;
        }
        if (!(await flush()) || !(await install(preview.sessions))) return;
        loaded(preview.sessions[0], preferences ? preview.settings : undefined);
        toast.success(
          preview.sessions.length === 1
            ? "Project imported"
            : preview.sessions.length + " projects imported",
        );
      } else {
        if (password !== repeat) throw Error("Passwords do not match.");
        if (!(await flush())) return;
        const count = await exportFile(
          current,
          all,
          secrets,
          session,
          preferences ? settings : undefined,
          password,
        );
        if (!count) return;
        toast.success(
          count === 1 ? "Project exported" : count + " projects exported",
        );
      }
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <Dialog.Portal container={overlays}>
        <Dialog.Backdrop className="backdrop" />
        <Dialog.Popup className="app-dialog archive-dialog">
          <Dialog.Close
            className="dialog-close"
            disabled={busy}
            aria-label="Close"
          >
            <X />
          </Dialog.Close>
          <Dialog.Title>
            {importing ? <FileUp /> : <FileDown />}
            {action}
          </Dialog.Title>
          <Dialog.Description>
            {importing
              ? preview
                ? "Projects will be imported as new copies."
                : "Choose a Just Request export (.jrexport)."
              : all
                ? "Current project and all projects in Recent projects."
                : current.project.name}
          </Dialog.Description>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void run();
            }}
          >
            <fieldset disabled={busy}>
              {importing ? (
                preview ? (
                  <>
                    <ul>
                      {preview.sessions.map((s) => (
                        <li key={s.slot}>
                          {s.project.name}
                          <small>{s.project.requests.length} requests</small>
                        </li>
                      ))}
                    </ul>
                    {preview.settings && (
                      <ToggleSetting
                        label="Apply application settings"
                        checked={preferences}
                        change={setPreferences}
                      />
                    )}
                  </>
                ) : (
                  <input
                    type="file"
                    aria-label="Export file"
                    accept=".jrexport"
                    required
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      setFile(undefined);
                      setError("");
                      setLocked(false);
                      setPassword("");
                      if (!f) return;
                      if (f.size > limit)
                        return setError("Export exceeds 128 MiB.");
                      try {
                        setLocked(
                          encrypted(
                            new Uint8Array(await f.slice(0, 16).arrayBuffer()),
                          ),
                        );
                        setFile(f);
                      } catch {
                        setError("Cannot read file.");
                      }
                    }}
                  />
                )
              ) : (
                <>
                  <ToggleSetting
                    label="Include secrets"
                    checked={secrets}
                    change={setSecrets}
                  />
                  <ToggleSetting
                    label="Include unsaved changes and session"
                    checked={session}
                    change={setSession}
                  />
                  <ToggleSetting
                    label="Include application settings"
                    checked={preferences}
                    change={setPreferences}
                  />
                  {!secrets && (
                    <p>
                      Secret variables will be empty. Check URLs, bodies and
                      custom headers for other credentials before sharing.
                    </p>
                  )}
                  {!session && <p>Only saved requests will be included.</p>}
                </>
              )}
              {!preview && (!importing || locked) && (
                <>
                  <label>
                    Password{!secrets && !importing ? " (optional)" : ""}
                    <input
                      aria-label="Password"
                      required={importing || secrets}
                      type="password"
                      autoComplete={
                        importing ? "current-password" : "new-password"
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </label>
                  {!importing && (secrets || password || repeat) && (
                    <label>
                      Confirm password
                      <input
                        aria-label="Confirm password"
                        type="password"
                        autoComplete="new-password"
                        value={repeat}
                        onChange={(e) => setRepeat(e.target.value)}
                      />
                    </label>
                  )}
                </>
              )}
              {!desktop && (importing || secrets) && (
                <p>
                  Web demo · Only the active project keeps secrets in memory.
                  Use desktop for a complete migration.
                </p>
              )}
              {error && <p role="alert">{error}</p>}
              <div className="dialog-actions">
                <button type="button" onClick={close}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary"
                  disabled={importing && !file}
                >
                  {busy && <LoaderCircle className="animate-spin" />}
                  {importing ? (preview ? "Import" : "Continue") : "Export"}
                </button>
              </div>
            </fieldset>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
