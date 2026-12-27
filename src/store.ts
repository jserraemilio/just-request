import { publicProject } from "./webSecrets";
import { create } from "zustand";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { type Project, example, readProject, newProject } from "./project";
import { demo, sample, type Req, type Reply } from "./model";
export const desktop = isTauri();
export const useProject = create(() => ({
  project: example,
  session: 0,
  active: String(sample[0].id),
  path: "",
  saved: example as Project | null,
  answers: desktop ? ({} as Record<string, Reply>) : { [sample[0].id]: demo },
}));
export const set = useProject.setState;
export async function send(r: Req, signal: AbortSignal): Promise<Reply> {
  signal.throwIfAborted();
  const headers = r.headers
    .filter((h) => h.on && h.key)
    .map((h) => [h.key, h.value]);
  if (r.token) headers.push(["Authorization", "Bearer " + r.token]);
  const request = { method: r.method, url: r.url, body: r.body, headers };
  if (!desktop) {
    const target = new URL(r.url);
    if (
      target.origin !== "https://dummyjson.com" ||
      target.username ||
      target.password
    )
      throw new Error(
        "Web preview supports https://dummyjson.com only. Use desktop for other APIs.",
      );
    if (
      headers.some(
        ([name]) =>
          !["accept", "content-type", "accept-language"].includes(
            name.toLowerCase(),
          ),
      )
    )
      throw new Error("Use desktop for authentication and custom headers.");
    if (import.meta.env.MODE === "pages") {
      const { pagesPreview } = await import("./pagesPreview");
      return pagesPreview(target, r.method, headers, r.body, signal);
    }
    const response = await fetch("/api/dummyjson", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal,
      redirect: "error",
    });
    if (!response.headers.get("content-type")?.includes("application/json"))
      throw new Error("Rust preview service unavailable.");
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Preview request failed.");
    return data;
  }
  const requestId = crypto.randomUUID();
  let finished = false;
  function stop() {
    void cancelPending().catch((error) =>
      console.error("Could not cancel HTTP request", error),
    );
  }
  async function cancelPending() {
    // A very fast click can reach Rust before the async send command starts.
    while (!finished) {
      if (await invoke<boolean>("cancel", { requestId })) return;
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
  }
  signal.addEventListener("abort", stop, { once: true });
  try {
    return await invoke<Reply>("send", {
      requestId,
      ...request,
    });
  } finally {
    finished = true;
    signal.removeEventListener("abort", stop);
  }
}
export async function choose() {
  const data = await invoke<{
    path: string;
    project: unknown;
    exists: boolean;
  } | null>("choose");
  if (!data) return null;
  const fallback = data.path.split(/[\\/]/).pop() || "My project";
  return {
    path: data.path,
    exists: data.exists,
    project: data.exists ? readProject(data.project) : newProject(fallback),
  };
}
export function downloadProject(project: Project) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(publicProject(project), null, 2)], {
      type: "application/json",
    }),
  );
  a.download = project.name.replace(/[^\p{L}\p{N}_. -]/gu, "_") + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function uploadProject() {
  return new Promise<Project | null>((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.oncancel = () => resolve(null);
    input.onchange = async () => {
      try {
        const file = input.files?.[0];
        resolve(file ? readProject(JSON.parse(await file.text())) : null);
      } catch (err) {
        reject(err);
      }
    };
    input.click();
  });
}
