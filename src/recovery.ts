import { invoke, isTauri } from "@tauri-apps/api/core";
import { useLayoutEffect, useRef } from "react";
import { toast } from "sonner";
import { restore, snapshot, type Session } from "./session";

const key = "just-request.session.v1";
const desktop = isTauri();
export async function recover() {
  const data = desktop
    ? await invoke("restore_session")
    : JSON.parse(localStorage.getItem(key) ?? "null");
  if (data && typeof data === "object" && "detached" in data)
    toast.warning(
      "Project changed or unavailable. Choose a folder when saving.",
    );
  return data ? restore(data) : null;
}

export function writeLocal(session: Session) {
  localStorage.setItem(key, JSON.stringify(snapshot(session)));
}

export function useRecovery(state: Session, enabled = true) {
  const latest = useRef(state);
  const timer = useRef<number | undefined>(undefined);
  const flush = useRef<() => Promise<boolean>>(async () => true);
  useLayoutEffect(() => {
    if (!enabled) return;
    let pending = Promise.resolve(true);
    let written: Session | undefined;
    function save() {
      const current = latest.current;
      if (written === current) return pending;
      written = current;
      const failed = () => {
        written = undefined;
        toast.error(
          "Session recovery failed. Save your project before closing.",
          { id: "recovery", duration: Infinity },
        );
        return false;
      };
      if (desktop) {
        pending = pending
          .then(async () => {
            await invoke("save_session", { data: snapshot(current) });
            return true;
          })
          .catch(failed);
      } else {
        try {
          writeLocal(current);
          pending = Promise.resolve(true);
        } catch {
          pending = Promise.resolve(failed());
        }
      }
      return pending;
    }
    flush.current = save;
    const hide = () => {
      if (document.hidden) void save();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", save);
    const off =
      desktop &&
      import("@tauri-apps/api/window").then(({ getCurrentWindow }) => {
        const win = getCurrentWindow();
        return win.onCloseRequested(async (e) => {
          e.preventDefault();
          if (
            (await save()) ||
            window.confirm("Recovery failed. Close and lose unsaved changes?")
          )
            await win.destroy();
        });
      });
    return () => {
      clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", save);
      if (off) void off.then((dispose) => dispose());
    };
  }, [enabled]);
  useLayoutEffect(() => {
    if (!enabled) return;
    latest.current = state;
    timer.current ??= window.setTimeout(() => {
      timer.current = undefined;
      void flush.current();
    }, 350);
  }, [
    enabled,
    state.environment,
    state.project,
    state.saved,
    state.path,
    state.tabs,
    state.expanded,
    state.panels,
  ]);
}
