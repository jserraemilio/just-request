import { describe, expect, it } from "vitest";
import { pair, request } from "./model";
import { newProject } from "./project";
import { startSession, visit, togglePin } from "./recent";
import {
  commitRequests,
  restore,
  sameRequest,
  savedIndex,
  snapshot,
} from "./session";

describe("manual saves and recovery", () => {
  const a = request(null, "A"),
    b = request(null, "B"),
    c = request(null, "C");
  const saved = { ...newProject("Test"), requests: [a, b] };
  const edited = {
    ...a,
    url: "https://example.com/?a=1&",
    params: [pair("a", "1", "note"), { ...pair("hidden"), on: false }],
    body: '{"unfinished":',
  };
  const project = { ...saved, requests: [edited, { ...b, token: "draft" }, c] };
  const session = {
    project,
    saved,
    path: "",
    tabs: togglePin(visit(visit(startSession(a.id), b.id), c.id), b.id),
    expanded: [],
    panels: { [a.id]: { pane: "Body" } },
  };
  it("only commits the active request", () => {
    expect(
      commitRequests(project, savedIndex(saved), new Set([a.id])).requests,
    ).toEqual([edited, b]);
    expect(
      commitRequests(project, savedIndex(saved), new Set([c.id])).requests,
    ).toEqual([a, b, c]);
  });
  it("saves only the selected batch and keeps other drafts out of the file", () => {
    expect(
      commitRequests(project, savedIndex(saved), new Set([a.id, c.id]))
        .requests,
    ).toEqual([edited, b, c]);
  });
  it("restores pinned order, history, incomplete JSON and disabled params without committing drafts", () => {
    const result = restore(JSON.parse(JSON.stringify(snapshot(session))));
    expect(result.project).toEqual(project);
    expect(result.saved).toEqual(saved);
    expect(result.tabs).toEqual(session.tabs);
    expect(result.panels).toEqual(session.panels);
    expect(result.tabs.history[0]).toBe(c.id);
  });
  it("handles projects with no saved requests and no open tabs", () => {
    const result = restore(
      snapshot({ ...session, saved: null, tabs: startSession() }),
    );
    expect(result.saved).toBeNull();
    expect(result.project).toEqual(project);
    expect(result.tabs.order).toEqual([]);
  });
  it("references clean entries and rejects stale tabs", () => {
    const data = snapshot({ ...session, project: saved });
    expect(data.project.requests).toEqual([a.id, b.id]);
    expect(() => restore(data)).toThrow();
  });
  it("compares editable fields by value", () => {
    expect(sameRequest(a, structuredClone(a))).toBe(true);
    for (const patch of [
      { name: "B" },
      { url: "x" },
      { method: "POST" },
      { body: " " },
      { token: "t" },
      { headers: [] },
      { params: [pair("x")] },
    ])
      expect(sameRequest({ ...a, ...patch }, a)).toBe(false);
  });
});
