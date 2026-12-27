import { z } from "zod";
import { publicSession } from "../webSecrets";
import { startSession } from "../recent";
import { restore, snapshot, type Session } from "../session";

const flag = z.boolean().optional(),
  dimension = z.number().finite().min(0).max(10000).optional();
const settingsSchema = z.object({
  workbench: z.boolean(),
  prefs: z.object({
    projectWindow: z.enum(["same", "new"]).optional(),
    light: flag,
    theme: z.enum(["System", "Dark", "Light"]).optional(),
    accent: z
      .string()
      .regex(/^#[0-9a-f]{6}$/i)
      .optional(),
    split: flag,
    hidden: flag,
    sidebarWidth: dimension,
    sidebar: z.enum(["left", "right"]).optional(),
    studioSplit: flag,
    workbenchSplit: flag,
    studioWidth: dimension,
    studioHeight: dimension,
    workbenchWidth: dimension,
    workbenchHeight: dimension,
    fontSize: z.number().min(8).max(48).optional(),
    tabSize: z.number().int().min(1).max(16).optional(),
    useTabs: flag,
    guideOpacity: z.number().min(0).max(100).optional(),
    lineNumbers: flag,
    wrap: flag,
  }),
});
export type Settings = {
  prefs: import("../ui/Preferences").Prefs;
  workbench: boolean;
};
const envelope = z.object({
  format: z.literal("just-request"),
  version: z.literal(1),
  settings: settingsSchema.optional(),
  projects: z.array(z.unknown()).min(1),
});
export function pack(
  items: Session[],
  secrets: boolean,
  session: boolean,
  settings: Settings | undefined,
  password: string,
) {
  if (secrets && !password.trim())
    throw Error("A password is required to include secrets.");
  const projects = items.map((item) => {
    const current = secrets ? item : publicSession(item, true);
    const saved = current.saved;
    const project = session
      ? current.project
      : (saved ?? { ...current.project, requests: [] });
    return snapshot({
      project,
      saved,
      path: "",
      environment: session ? current.environment : undefined,
      tabs: session ? current.tabs : startSession(project.requests[0]?.id),
      panels: session ? current.panels : {},
      expanded: session ? current.expanded : [],
    });
  });
  return JSON.stringify(
    envelope.parse({ format: "just-request", version: 1, projects, settings }),
  );
}
export function unpack(text: string) {
  try {
    const { projects, settings } = envelope.parse(JSON.parse(text));
    const sessions = projects.map((p) => {
      const s = restore(p);
      const id = crypto.randomUUID();
      s.path = "";
      s.slot = crypto.randomUUID();
      s.project.id = id;
      if (s.saved) s.saved.id = id;
      return s;
    });
    return { sessions, settings };
  } catch {
    throw Error("Invalid or incompatible Just Request export.");
  }
}
