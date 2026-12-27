import { invoke, isTauri } from "@tauri-apps/api/core";
import { snapshot, type Session } from "../session";
import { remember, recentProjects } from "../projects";
import { recover, writeLocal } from "../recovery";
import { pack, unpack, type Settings } from "./archive";

async function convert<T extends string | Uint8Array>(
  input: T,
  password: string,
) {
  const worker = new Worker(new URL("./codec.worker.ts", import.meta.url), {
    type: "module",
  });
  try {
    return await new Promise<
      T extends string ? Uint8Array<ArrayBuffer> : string
    >((resolve, reject) => {
      worker.onerror = () =>
        reject(Error("Could not start the export worker."));
      worker.onmessage = ({ data }) =>
        data.error ? reject(Error(data.error)) : resolve(data.value);
      worker.postMessage({ input, password });
    });
  } finally {
    worker.terminate();
  }
}

export async function exportFile(
  current: Session,
  all: boolean,
  secrets: boolean,
  session: boolean,
  settings: Settings | undefined,
  password: string,
) {
  const items = [current];
  if (all)
    for (const item of recentProjects()) {
      if (item.slot === current.slot) continue;
      const previous = await recover(item.slot);
      if (!previous) throw Error("Session unavailable: " + item.name);
      items.push(previous);
    }
  const bytes = await convert(
    pack(items, secrets, session, settings, password),
    password,
  );
  if (isTauri()) {
    if (!(await invoke<boolean>("export_archive", bytes))) return 0;
  } else {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([bytes], { type: "application/octet-stream" }),
    );
    link.download =
      (all
        ? "Just Request"
        : current.project.name.replace(/[^\p{L}\p{N}_. -]/gu, "_")) +
      ".jrexport";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }
  return items.length;
}
export async function readFile(file: File, password: string) {
  return unpack(
    await convert(new Uint8Array(await file.arrayBuffer()), password),
  );
}

export async function install(sessions: Session[]) {
  if (isTauri()) {
    const roots = await invoke<{ path: string; slot: string }[] | null>(
      "import_archive",
      { sessions: sessions.map(snapshot) },
    );
    if (!roots) return false;
    sessions.forEach((s, i) => {
      Object.assign(s, roots[i]);
      s.saved ??= { ...s.project, requests: [] };
    });
    for (const s of sessions.slice().reverse()) remember(s, s === sessions[0]);
  } else {
    // All imported slots are new. Undo partial writes on quota errors.
    const active = sessionStorage.getItem("just-request.active");
    try {
      for (const s of sessions.slice().reverse()) writeLocal(s);
    } catch (e) {
      for (const s of sessions) {
        localStorage.removeItem("just-request.session.v1." + s.slot);
        localStorage.removeItem("just-request.recent." + s.slot);
      }
      if (active) sessionStorage.setItem("just-request.active", active);
      throw e;
    }
  }
  return true;
}
