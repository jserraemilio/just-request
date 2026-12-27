import type { Project } from "./project";
import type { Session } from "./session";
import { token, type Variable } from "./variables";

const authorization = (key: string) =>
  /^(proxy-)?authorization$/i.test(key.trim());

// Check both sides of a snapshot before deduplicating clean requests.
// A variable may have been public in the last committed version.
function sensitive(...projects: (Project | null)[]) {
  const names = new Set<string>();
  const locked = new Set<string>();
  const scan = (text: string) => {
    for (const match of text.matchAll(token)) names.add(match[1]);
  };
  for (const p of projects) {
    if (!p) continue;
    for (const r of p.requests) {
      scan(r.token);
      for (const h of r.headers) if (authorization(h.key)) scan(h.value);
    }
    if (!p.bindings) continue;
    const mark = (vars: Variable[], scope = "") => {
      for (const v of vars) if (v.secret) locked.add(scope + ":" + v.name);
    };
    mark(p.bindings.variables);
    for (const e of p.bindings.environments) mark(e.variables, e.id);
  }
  return (scope: string) => (v: Variable) =>
    names.has(v.name) || locked.has(scope + ":" + v.name)
      ? { ...v, value: "" }
      : v;
}

export function publicProject(
  project: Project,
  redact = sensitive(project),
): Project {
  const b = project.bindings;
  return {
    ...project,
    requests: project.requests.map((r) => ({
      ...r,
      token: "",
      headers: r.headers.map((h) =>
        authorization(h.key) ? { ...h, value: "", raw: undefined } : h,
      ),
    })),
    bindings: b && {
      variables: b.variables.map(redact("")),
      environments: b.environments.map((e) => ({
        ...e,
        variables: e.variables.map(redact(e.id)),
      })),
    },
  };
}
export function publicSession(session: Session): Session {
  const redact = sensitive(session.project, session.saved);
  return {
    ...session,
    project: publicProject(session.project, redact),
    saved: session.saved && publicProject(session.saved, redact),
  };
}
