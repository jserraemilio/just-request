import { publicSession } from "./webSecrets";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useLayoutEffect, useRef } from "react";
import { useProject } from "./store";
import type { Bindings } from "./variables";
import { toast } from "sonner";
import { restore, snapshot, type Session } from "./session";

import { remember, recentProjects, openSeparate } from "./projects";
import { getCurrentWindow } from "@tauri-apps/api/window";
const key = "just-request.session.v1";
const desktop = isTauri();
export async function recover(slot?: string) {
  if (!slot) {
    const label = desktop ? getCurrentWindow().label : "";
    const requested = desktop
      ? label.startsWith("project-")
        ? label.slice(8, 44)
        : ""
      : location.hash.match(/^#project=([a-f0-9-]{36})$/)?.[1];
    const current = !desktop && sessionStorage.getItem("just-request.active");
    slot =
      requested ||
      (current && localStorage.getItem(key + "." + current)
        ? current
        : recentProjects()[0]?.slot);
  }
  const data = desktop
    ? await invoke("restore_session", { slot })
    : JSON.parse(localStorage.getItem(slot ? key + "." + slot : key) ?? "null");
  if (data && typeof data === "object" && "detached" in data)
    toast.warning(
      "Project changed or unavailable. Choose a folder when saving.",
    );
  return data ? restore(data) : null;
}

export function writeLocal(session: Session) {
  localStorage.setItem(
    session.slot ? key + "." + session.slot : key,
    JSON.stringify(snapshot(publicSession(session))),
  );
  remember(session);
}

export function useRecovery(state: Session, enabled = true) {
  const latest = useRef(state);
  const staged = useRef<Bindings | undefined>(undefined);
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
      const bindings = staged.current;
      const persist = !!bindings && current.project.bindings === bindings;
      if (persist) staged.current = undefined;
      const failed = (reason?: unknown) => {
        written = undefined;
        toast.error(
          typeof reason === "string"
            ? "Session not saved. " + reason
            : "Session recovery failed. Save your project before closing.",
          { id: "recovery", duration: Infinity },
        );
        return false;
      };
      if (desktop) {
        pending = pending
          .then(async () => {
            // Serialize project and recovery writes, including the final window close.
            // Only merge bindings into the last committed version, never into request drafts.
            let saved = current.saved;
            if (current.path && useProject.getState().path === current.path) {
              saved = useProject.getState().saved;
              if (persist && saved && bindings) {
                const next = { ...saved, bindings };
                try {
                  await invoke("save", {
                    path: current.path,
                    project: next,
                    expected: saved,
                  });
                  if (useProject.getState().saved === saved)
                    useProject.setState({ saved: next });
                  saved = next;
                } catch (error) {
                  if (current.project.bindings === bindings)
                    staged.current = bindings;
                  toast.error(
                    "Environments kept in session only. " + String(error),
                    { id: "environment-write", duration: Infinity },
                  );
                }
              }
            }
            await invoke("save_session", {
              data: snapshot({ ...current, saved }),
            });
            remember(current);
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
    state.slot,
    state.environment,
    state.project,
    state.saved,
    state.path,
    state.tabs,
    state.expanded,
    state.panels,
  ]);
  return {
    flush: () => flush.current(),
    stageBindings: (bindings: Bindings) => {
      staged.current = bindings;
    },
  };
}

export async function launchSession(session: Session) {
  const slot = crypto.randomUUID();
  const data = snapshot({
    ...(desktop ? session : publicSession(session)),
    slot,
  });
  if (desktop) await invoke("save_session", { data, staging: true });
  else localStorage.setItem(key + "." + slot, JSON.stringify(data));
  await openSeparate(slot);
}
