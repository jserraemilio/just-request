import { create } from "zustand";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { parse, demo, sample, type Req, type Reply } from "./model";
export const desktop = isTauri();
export const useWorkspace = create(() => ({
  items: sample,
  active: sample[0].id,
  path: "",
  changed: false,
  answers: desktop ? ({} as Record<string, Reply>) : { [sample[0].id]: demo },
}));
export const set = useWorkspace.setState;
export async function send(r: Req): Promise<Reply> {
  if (!desktop) {
    await new Promise((resolve) => setTimeout(resolve, 300));
    return r.url.startsWith("https://dummyjson.com/users?")
      ? demo
      : {
          ...demo,
          body: JSON.stringify({
            preview: true,
            method: r.method,
            url: r.url,
            body: r.body,
          }),
        };
  }
  return invoke("send", {
    method: r.method,
    url: r.url,
    body: r.body,
    headers: [
      ...r.headers.filter((h) => h.on && h.key).map((h) => [h.key, h.value]),
      ...(r.token ? [["Authorization", "Bearer " + r.token]] : []),
    ],
  });
}
export async function choose() {
  const data = await invoke<{ path: string; items: Req[] } | null>("choose");
  if (!data) return false;
  if (
    !Array.isArray(data.items) ||
    data.items.some(
      (x) =>
        !x ||
        !["name", "group", "url", "method", "id", "body", "token"].every(
          (k) => typeof x[k as keyof Req] === "string",
        ) ||
        ![x.params, x.headers].every(
          (a) =>
            Array.isArray(a) &&
            a.every(
              (p) =>
                p &&
                typeof p.key === "string" &&
                typeof p.value === "string" &&
                typeof p.on === "boolean",
            ),
        ),
    )
  )
    throw Error("Invalid workspace file");
  for (const item of data.items) item.params = parse(item.url, item.params);
  return data;
}
