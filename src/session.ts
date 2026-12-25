import { z } from "zod";
import type { Pair, Req } from "./model";
import { readProject, type Project } from "./project";
import type { Recent } from "./recent";

function samePairs(a: Pair[], b: Pair[]) {
  return (
    a === b ||
    (a.length === b.length &&
      a.every((p, i) => {
        const q = b[i];
        return (
          p.key === q.key &&
          p.value === q.value &&
          p.note === q.note &&
          p.on === q.on
        );
      }))
  );
}

// Position and parent are project structure. Raw query encoding is already in url.
export function sameRequest(a: Req, b?: Req) {
  return (
    a === b ||
    (!!b &&
      a.name === b.name &&
      a.url === b.url &&
      a.method === b.method &&
      a.token === b.token &&
      a.body === b.body &&
      samePairs(a.params, b.params) &&
      samePairs(a.headers, b.headers))
  );
}

export function savedIndex(saved: Project | null) {
  return new Map(saved?.requests.map((r) => [r.id, r]));
}

// Preserve other requests' committed content, including when their folders move.
export function commitRequests(
  project: Project,
  saved: Map<string, Req>,
  selected: ReadonlySet<string>,
): Project {
  const requests: Req[] = [];
  for (const r of project.requests) {
    const previous = saved.get(r.id);
    if (selected.has(r.id)) requests.push(r);
    else if (previous)
      requests.push({
        ...previous,
        folderId: r.folderId,
        position: r.position,
      });
  }
  return { ...project, requests };
}

const strings = z.array(z.string());
const stateSchema = z.object({
  version: z.literal(1),
  slot: z.string().uuid().optional(),
  environment:z.string().optional(),
  path: z.string(),
  tabs: z.object({
    order: strings,
    history: strings,
    closed: strings,
    pinned: z.number().int().nonnegative(),
  }),
  expanded: strings,
  panels: z.record(
    z.string(),
    z.object({ pane: z.string().optional(), view: z.string().optional() }),
  ),
});
export type Session = {
  slot?: string;
  project: Project;
  saved: Project | null;
  environment?:string;
  path: string;
  tabs: Recent;
  expanded: string[];
  panels: Record<string, { pane?: string; view?: string }>;
};

// Clean requests reuse their saved data. Responses never enter the recovery file.
export function snapshot({ project, saved, ...ui }: Session) {
  const index = savedIndex(saved);
  const requests = project.requests.map((r) => {
    const old = index.get(r.id);
    return old &&
      sameRequest(r, old) &&
      old.folderId === r.folderId &&
      old.position === r.position
      ? r.id
      : r;
  });
  return { version: 1, ...ui, saved, project: { ...project, requests } };
}

export function restore(value: unknown): Session {
  const ui = stateSchema.parse(value);
  const data = value as ReturnType<typeof snapshot>;
  const saved = data.saved === null ? null : readProject(data.saved, true);
  const index = savedIndex(saved);
  const project = readProject(
    {
      ...data.project,
      requests: data.project.requests.map((r) =>
        typeof r === "string" ? index.get(r) : r,
      ),
    },
    true,
  );
  const { order, closed, pinned, history } = ui.tabs;
  const ids = new Set(project.requests.map((r) => r.id));
  const open = new Set(order);
  if (
    (saved && project.id !== saved.id) ||
    pinned > order.length ||
    new Set([...order, ...closed]).size !== order.length + closed.length ||
    [...order, ...closed].some((id) => !ids.has(id)) ||
    history.length !== order.length ||
    new Set(history).size !== order.length ||
    history.some((id) => !open.has(id))
  )
    throw Error("Invalid session");
  return { ...ui, project, saved };
}
