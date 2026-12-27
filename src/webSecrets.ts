import type { Project } from "./project";
import type { Session } from "./session";
import { token, type Variable } from "./variables";

const authorization = (key: string, sharing: boolean) =>
  /^(proxy-)?authorization$/i.test(key.trim()) ||
  (sharing &&
    /^(cookie|set-cookie|(?:x-)?api-key|x-auth-token)$/i.test(key.trim()));

export function credentialNames(
  sharing: boolean,
  ...projects: (Project | null)[]
) {
  const names = new Set<string>();
  const scan = (text: string) => {
    for (const match of text.matchAll(token)) names.add(match[1]);
  };
  for (const p of projects) {
    if (!p) continue;
    for (const r of p.requests) {
      scan(r.token);
      for (const h of r.headers)
        if (authorization(h.key, sharing)) scan(h.value);
    }
  }
  return names;
}

// Check both sides of a snapshot before deduplicating clean requests.
// A variable may have been public in the last committed version.
function sensitive(sharing: boolean, ...projects: (Project | null)[]) {
  const names = credentialNames(sharing, ...projects);
  const locked = new Set<string>();
  const protectedValues = new Set<string>();
  for (const p of projects) {
    if (!p) continue;
    if (!p.bindings) continue;
    const mark = (vars: Variable[], scope = "") => {
      for (const v of vars) if (v.secret) locked.add(scope + ":" + v.name);
    };
    mark(p.bindings.variables);
    for (const e of p.bindings.environments) mark(e.variables, e.id);
  }
  // A rename can leave the same secret under its previous name in saved.
  if (sharing)
    for (const p of projects) {
      if (!p?.bindings) continue;
      for (const scope of [
        { id: "", variables: p.bindings.variables },
        ...p.bindings.environments,
      ]) {
        for (const v of scope.variables)
          if (
            v.value &&
            (names.has(v.name) || locked.has(scope.id + ":" + v.name))
          )
            protectedValues.add(v.value);
      }
    }
  return (scope: string) => (v: Variable) =>
    names.has(v.name) ||
    locked.has(scope + ":" + v.name) ||
    protectedValues.has(v.value)
      ? { ...v, value: "", ...(sharing ? { secret: true } : {}) }
      : v;
}

export function publicProject(
  project: Project,
  redact = sensitive(false, project),
  sharing = false,
): Project {
  const b = project.bindings;
  return {
    ...project,
    requests: project.requests.map((r) => ({
      ...r,
      token: reference(r.token),
      headers: r.headers.map((h) =>
        authorization(h.key, sharing)
          ? { ...h, value: reference(h.value), raw: undefined }
          : h,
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
export function publicSession(session: Session, sharing = false): Session {
  const redact = sensitive(sharing, session.project, session.saved);
  return {
    ...session,
    project: publicProject(session.project, redact, sharing),
    saved: session.saved && publicProject(session.saved, redact, sharing),
  };
}

// Keep only pure variable references, never literal credentials.
function reference(value: string) {
  return /^(?:Bearer +)?\{\{\s*[A-Za-z_][\w.-]*\s*\}\}$/i.test(value)
    ? value
    : "";
}
