import { isTauri, invoke } from "@tauri-apps/api/core";
import { z } from "zod";
import type { Session } from "./session";

const prefix = "just-request.recent.";
const entry = z.object({
  slot: z.string().uuid(),
  name: z.string(),
  path: z.string(),
  time: z.number(),
});
export type RecentProject = z.infer<typeof entry>;

export function recentProjects() {
  const entries: RecentProject[] = [];
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix)) continue;
    try {
      const project = entry.parse(JSON.parse(localStorage.getItem(key)!));
      entries.push(project);
    } catch {
      /* Ignore damaged index entries. */
    }
  }
  return entries.sort((a, b) => b.time - a.time);
}

let lastSlot: string | undefined;
export function remember({ slot, project, path }: Session, refresh = true) {
  if (!slot) return;
  const key = prefix + slot;
  const name = project.name;
  if (lastSlot === slot) {
    const old = JSON.parse(localStorage.getItem(key) ?? "null");
    if (old?.name === name && old?.path === path) return;
  }
  localStorage.setItem(
    key,
    JSON.stringify({ name, path, slot, time: Date.now() }),
  );
  lastSlot = slot;
  if (isTauri()) {
    if (refresh) updateTasks();
  } else {
    sessionStorage.setItem("just-request.active", slot);
    if (location.hash.startsWith("#project="))
      history.replaceState(null, "", "#project=" + slot);
  }
}

export async function openSeparate(slot: string) {
  if (isTauri()) await invoke("open_project_window", { slot });
  else window.open("#project=" + slot, "_blank", "noopener");
}

export function updateTasks() {
  const entries = recentProjects()
    .slice(0, 5)
    .map((p) => [p.slot, p.name]);
  void invoke("update_tasks", { entries }).catch((error) =>
    console.warn("Could not update taskbar", error),
  );
}
