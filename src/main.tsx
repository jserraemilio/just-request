import { ArchiveDialog, type Operation } from "./ui/ArchiveDialog";
import logo from "../logo.svg";
import "@fontsource-variable/inter/index.css";
import "./style.css";
import { useRef, useState, useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
} from "@tanstack/react-query";
import {
  startSession,
  visit,
  dismiss,
  closeTabs,
  togglePin,
  type CloseScope,
  type Recent,
} from "./recent";
import { RequestTabs } from "./ui/RequestTabs";
import { CloseTabsDialog } from "./ui/CloseTabsDialog";
import { RequestDialog } from "./ui/RequestDialog";
import { editorDefaults, indentation } from "./ui/EditorSettings";
import { Preferences, type Prefs } from "./ui/Preferences";
import { Toaster, toast } from "sonner";
import "./ui/shell.css";
import { environmentColor } from "./ui/EnvironmentColor";
import {
  positionOf,
  reinsert,
  restoreBindings,
  type BindingDeletion,
} from "./deletion";
import { useDeletionUndo } from "./ui/useDeletionUndo";
import { EnvironmentPicker, VariablesDialog } from "./ui/Variables";
import { overlays } from "./ui/overlays";
import { UrlInput } from "./ui/UrlInput";
import { VariablesContext } from "./ui/VariableInput";
import { defineVariable, valuesFor, resolveRequest } from "./variables";

import { Button } from "./ui/button";

import { MethodSelect } from "./ui/MethodSelect";
import {
  ChevronsRight,
  RotateCcw,
  PanelsTopLeft,
  Settings,
  Folder,
  PanelLeft,
  PanelRight,
  Columns2,
  SendHorizontal,
  X,
  Save,
  Rows2,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { request, parse, type Req } from "./model";
import {
  downloadProject,
  uploadProject,
  choose,
  desktop,
  send,
  set,
  useProject,
} from "./store";
import {
  type Project,
  newProject,
  folderTrail,
  putFolder,
  removeFolder,
} from "./project";
import { RequestPanes } from "./ui/RequestPanes";
import { WindowControls } from "./ui/WindowControls";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { Tools } from "./ui/SidebarTools";
import { ProjectMenu } from "./ui/ProjectMenu";
import { recentProjects, openSeparate, type RecentProject } from "./projects";
import { RenameContext, type RenameTarget } from "./ui/InlineRename";
import { appendFolder } from "./tree";
import { Sidebar } from "./ui/Sidebar";
import { RequestPanel } from "./ui/RequestPanel";
import { preloadEditor } from "./ui/LazyEditor";
import { ResponsePanel } from "./ui/ResponsePanel";
function pretty(text: string, indent: string) {
  try {
    return JSON.stringify(JSON.parse(text), null, indent);
  } catch {
    return text;
  }
}
import {
  commitRequests,
  savedIndex,
  sameRequest,
  type Session,
} from "./session";
import { updateTasks } from "./projects";
import { useRecovery, recover, writeLocal, launchSession } from "./recovery";
function App({
  lab,
  initial,
  titlebar,
}: {
  lab?:
    | typeof import("./prototypes/projects")
    | typeof import("./prototypes/headers");
  initial: Session | null;
  titlebar: boolean;
}) {
  const [blank, setBlank] = useState(
    () => desktop && getCurrentWindow().label.startsWith("project-blank-"),
  );
  useEffect(() => {
    if (blank) updateTasks();
  }, [blank]);
  useEffect(() => {
    // Windows starts hidden. Show the real UI once React has committed the restored theme and layout.
    if (titlebar) void getCurrentWindow().show();
  }, [titlebar]);
  const [design, chooseDesign] = useState(lab?.initial ?? "");
  const { project, active, path, saved, answers, session } = useProject();
  const { requests: items, folders } = project;
  useEffect(() => {
    if (!lab)
      document.title = blank
        ? "Just Request"
        : project.name + " · Just Request";
    else
      document.title =
        project.name + " · Just Request · Prototype " + design.toUpperCase();
  }, [lab, project.name, design, blank]);
  const baseline = useMemo(() => savedIndex(saved), [saved]);
  const dirty = useMemo(
    () =>
      new Set(
        items
          .filter((item) => !sameRequest(item, baseline.get(item.id)))
          .map((item) => item.id),
      ),
    [items, baseline],
  );
  const [environment, setEnvironment] = useState(
    initial?.environment ??
      (lab && "initialEnvironment" in lab ? lab.initialEnvironment : ""),
  );
  const [archive, setArchive] = useState<Operation>();
  const [managing, manageVariables] = useState(false);
  const values = useMemo(
    () => valuesFor(project.bindings, environment),
    [project.bindings, environment],
  );
  const bindingsChanged = useMemo(
    () => JSON.stringify(project.bindings) !== JSON.stringify(saved?.bindings),
    [project.bindings, saved],
  );
  const changed =
    bindingsChanged ||
    !saved ||
    dirty.size > 0 ||
    project.name !== saved.name ||
    JSON.stringify(folders) !== JSON.stringify(saved.folders) ||
    items.length !== saved.requests.length ||
    items.some(
      (item, i) =>
        item.id !== saved.requests[i].id ||
        item.folderId !== saved.requests[i].folderId ||
        item.position !== saved.requests[i].position,
    );
  const saving = useRef(false);
  const [target, setTarget] = useState<string | null>(null);
  const dialogRequest = items.find((item) => item.id === target);
  const folder = folders.find((f) => f.id === target);
  const [renaming, setRenaming] = useState<RenameTarget | null>(null);
  function rename(target: RenameTarget) {
    setSettings(false);
    setRenaming(target);
  }
  function finishRename(name?: string) {
    if (renaming && name) {
      const { kind, id } = renaming;
      if (kind === "project") edit({ name });
      else if (kind === "folder" && renaming.createIn !== undefined) {
        const next = appendFolder(project, {
          id,
          name,
          parentId: renaming.createIn,
        });
        edit(next);
        reveal(id, next.folders);
        toast.success("Folder created");
      } else if (kind === "folder") {
        const current = folders.find((f) => f.id === id);
        if (current)
          edit({ folders: putFolder(folders, { ...current, name }) });
      } else {
        const current = items.find((item) => item.id === id);
        if (current) {
          change({ name }, current);
          toast.success("Request renamed");
        }
      }
    }
    setRenaming(null);
  }
  function manage(action: string, id: string | null = null) {
    if (action === "New folder" || action === "New subfolder") {
      search("");
      if (innerWidth <= 720) setMobileMenu(true);
      else if (hidden) patch({ hidden: false });
      reveal(id);
      rename({ kind: "folder", id: crypto.randomUUID(), createIn: id });
      return;
    }
    if (action === "Rename folder" && id) {
      rename({ kind: "folder", id });
      return;
    }
    setTarget(id);
    open(action);
  }
  function edit(data: Partial<Project>) {
    set({ project: { ...project, ...data } });
  }
  function reveal(folderId: string | null, tree = folders) {
    const ids = folderTrail(tree, folderId).map((f) => f.id);
    expand((old) => Array.from(new Set([...old, ...ids])));
  }
  const r = items.find((x) => x.id === active),
    answer = answers[active];
  const [filter, search] = useState(""),
    [expanded, expand] = useState(initial?.expanded ?? ["Users", "Products"]),
    [modal, open] = useState(lab?.initialDialog ?? ""),
    [settings, setSettings] = useState(false),
    [raw, toggle] = useState(false);
  const [prefs, savePrefs] = useState<Prefs>(() =>
    lab ? { studioSplit: true } : JSON.parse(localStorage.prefs || "{}"),
  );
  const [systemLight, followSystem] = useState(
    () => matchMedia("(prefers-color-scheme:light)").matches,
  );
  useEffect(() => {
    const q = matchMedia("(prefers-color-scheme:light)");
    const update = () => followSystem(q.matches);
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);
  const [workbench, variant] = useState(() =>
    desktop
      ? localStorage.interface === "workbench"
      : new URLSearchParams(location.search).get("ui") === "workbench",
  );
  const [startPage, startAt] = useState("Appearance");
  const [tabs, setTabs] = useState(() => initial?.tabs ?? startSession(active));
  const [panels, setPanels] = useState<
    Record<string, { pane?: string; view?: string }>
  >(initial?.panels ?? {});
  const Toolbar = lab?.Tools ?? Tools;
  const [slot, setSlot] = useState(() => initial?.slot ?? crypto.randomUUID());
  const recovery = {
    slot,
    environment,
    project,
    saved,
    path,
    tabs,
    panels,
    expanded,
  };
  const { flush, stageBindings } = useRecovery(recovery, !lab && !blank);
  const restoreEditor = useRef<((d: BindingDeletion) => boolean) | null>(null);
  const deleted = useDeletionUndo(session, (d) => {
    if (d.kind === "request") {
      const item =
        d.item.folderId && !folders.some((f) => f.id === d.item.folderId)
          ? { ...d.item, folderId: null, position: undefined }
          : d.item;
      edit({ requests: reinsert(items, item, d.position, (r) => r.id) });
      if (d.tab >= 0) {
        setTabs((t) => {
          const order = t.order.slice();
          order.splice(
            d.pinned ? Math.min(t.pinned, d.tab) : Math.max(t.pinned, d.tab),
            0,
            item.id,
          );
          const history =
            d.active || !t.history.length
              ? [item.id, ...t.history]
              : [...t.history, item.id];
          return { ...t, order, history, pinned: t.pinned + Number(d.pinned) };
        });
        if (d.active || !active) {
          set({ active: item.id });
          reveal(item.folderId);
        }
      }
      return true;
    }
    if (restoreEditor.current) {
      if (!restoreEditor.current(d)) return false;
    } else {
      const bindings = project.bindings && restoreBindings(project.bindings, d);
      if (!bindings) return false;
      stageBindings(bindings);
      edit({ bindings });
    }
    if (d.kind === "environment" && d.active && !environment)
      setEnvironment(d.item.id);
    return true;
  });
  const { pane = "Params", view = "Body" } = panels[active] ?? {};
  function updatePanel(id: string, patch: { pane?: string; view?: string }) {
    setPanels((current) => ({
      ...current,
      [id]: { ...current[id], ...patch },
    }));
  }
  const tab = (pane: string) => updatePanel(active, { pane });
  const show = (view: string) => updatePanel(active, { view });
  const visible = useMemo(() => {
    const requests = new Map<string, Req>(items.map((item) => [item.id, item]));
    return tabs.order
      .map((id) => requests.get(id))
      .filter((x): x is Req => !!x);
  }, [items, tabs.order]);
  const previous = visible.find((x) => x.id === tabs.history[1]);
  const lastClosed = items.find((item) => item.id === tabs.closed[0]);
  const reopen = lastClosed ? () => select(lastClosed) : undefined;
  const [closing, setClosing] = useState<{
    next: Recent;
    requests: Req[];
  } | null>(null);
  function closeTab(id: string, scope: CloseScope) {
    if (closing || saving.current) return;
    const next = closeTabs(tabs, id, scope);
    const retained = new Set(next.order);
    const requests = visible.filter(
      (x) => !retained.has(x.id) && dirty.has(x.id),
    );
    if (requests.length) setClosing({ next, requests });
    else finishClose(next);
  }
  function discardAndClose() {
    if (!closing) return;
    const discarded = new Set(closing.requests.map((x) => x.id));
    // Keep every other working copy, even if it is an unsaved draft.
    const keep = new Set(
      items.filter((x) => !discarded.has(x.id)).map((x) => x.id),
    );
    const nextProject = commitRequests(project, baseline, keep);
    const removed = new Set(
      closing.requests.filter((x) => !baseline.has(x.id)).map((x) => x.id),
    );
    const nextPanels = { ...panels };
    const nextAnswers = { ...answers };
    for (const id of removed) {
      pending.get(id)?.abort();
      delete nextPanels[id];
      delete nextAnswers[id];
    }
    setPanels(nextPanels);
    set({ project: nextProject, answers: nextAnswers });
    finishClose({
      ...closing.next,
      closed: closing.next.closed.filter((id) => !removed.has(id)),
    });
  }
  function finishClose(next: Recent) {
    setClosing(null);
    setTabs(next);
    const nextActive = next.history[0] ?? "";
    if (nextActive === active) return;
    set({ active: nextActive });
    const item = items.find((x) => x.id === nextActive);
    if (item) reveal(item.folderId);
  }
  const [mobileMenu, setMobileMenu] = useState(false);
  const [narrow, setNarrow] = useState(() => innerWidth <= 950);
  useEffect(() => {
    const update = () => setNarrow(innerWidth <= 950);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  const light =
    prefs.theme === "System"
      ? systemLight
      : prefs.theme
        ? prefs.theme === "Light"
        : !!prefs.light;
  const { hidden } = prefs;
  const editor = { ...editorDefaults, ...prefs, light };
  const indent = indentation(editor);
  const accent = prefs.accent ?? (workbench ? "#55d9b2" : "#a18bff");
  const luminance = [1, 3, 5].reduce(
    (sum, start, i) =>
      sum +
      [0.2126, 0.7152, 0.0722][i] *
        (parseInt(accent.slice(start, start + 2), 16) / 255) ** 2.2,
    0,
  );
  const contrast = luminance < 0.2 ? "white" : "#14141e";
  const side = workbench
    ? (prefs.workbenchSplit ?? true)
    : (prefs.studioSplit ?? prefs.split ?? false);
  const split = side && !narrow;
  const paneKey = workbench
    ? split
      ? "workbenchWidth"
      : "workbenchHeight"
    : split
      ? "studioWidth"
      : "studioHeight";
  useEffect(() => {
    if (lab) return;
    const sync = (e: StorageEvent) => {
      if (e.key === "prefs") savePrefs(JSON.parse(e.newValue ?? "{}"));
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [lab]);
  function patch(data: Prefs, reset = false) {
    const next = reset ? {} : { ...prefs, ...data };
    savePrefs(next);
    if (!lab) localStorage.prefs = JSON.stringify(next);
  }
  function layout(value: boolean) {
    patch({
      [workbench ? "workbenchSplit" : "studioSplit"]: value,
    });
  }
  function switchUI(next: boolean) {
    variant(next);
    if (lab) return;
    if (desktop) localStorage.interface = next ? "workbench" : "studio";
    else history.replaceState(null, "", next ? "?ui=workbench" : "?ui=studio");
  }
  const openSettings = () => {
    startAt("Appearance");
    setSettings((v) => !v);
    setMobileMenu(false);
  };
  function revealRequest(item: Req) {
    setSettings(false);
    if (innerWidth <= 720) setMobileMenu(true);
    else if (hidden) patch({ hidden: false });
    search("");
    reveal(item.folderId);
    requestAnimationFrame(() => {
      const row = document.querySelector<HTMLButtonElement>(
        '.tree [data-request-id="' + CSS.escape(item.id) + '"] .item',
      );
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "nearest" });
    });
  }
  function toggleSidebar() {
    if (innerWidth <= 720) setMobileMenu(!mobileMenu);
    else patch({ hidden: !hidden });
  }
  function notify(text: string) {
    if (text === "Copied" || text === "Project saved") toast.success(text);
    else toast.error(text);
  }
  const newWindow = !blank && prefs.projectWindow === "new";
  async function launchProject(next: Project, root = "", dirty = false) {
    const first = next.requests[0];
    await launchSession({
      project: next,
      path: root,
      saved: dirty ? null : next,
      tabs: startSession(first?.id),
      panels: {},
      expanded: first
        ? folderTrail(next.folders, first.folderId).map((f) => f.id)
        : [],
    });
  }
  async function switchProject(item: RecentProject) {
    if (saving.current) return;
    saving.current = true;
    try {
      if (newWindow) return await openSeparate(item.slot);
      if (!(await flush())) return;
      if (desktop && (await invoke("focus_project", { slot: item.slot })))
        return;
      const previous = await recover(item.slot);
      if (!previous) throw Error("Project session unavailable");
      load(previous.project, previous.path, false, previous);
    } catch (error) {
      toast.error(String(error));
    } finally {
      saving.current = false;
    }
  }
  function load(next: Project, root = "", dirty = false, previous?: Session) {
    setBlank(false);
    setSlot(previous?.slot ?? crypto.randomUUID());
    pending.forEach((controller) => controller.abort());
    setPending(new Map());
    const first = next.requests[0];
    set({
      project: next,
      active: previous ? (previous.tabs.history[0] ?? "") : (first?.id ?? ""),
      path: root,
      saved: previous ? previous.saved : dirty ? null : next,
      answers: {},
      session: session + 1,
    });
    setEnvironment(previous?.environment ?? "");
    setTabs(previous?.tabs ?? startSession(first?.id));
    setPanels(previous?.panels ?? {});
    search("");
    setMobileMenu(false);
    setSettings(false);
    expand(
      previous?.expanded ??
        (first
          ? folderTrail(next.folders, first.folderId).map((f) => f.id)
          : []),
    );
  }
  async function submit(value: string) {
    try {
      if (modal === "New project") {
        if (!(await flush())) return;
        if (newWindow) await launchProject(newProject(value), "", true);
        else load(newProject(value), "", true);
      } else if (folder && modal === "Delete folder") {
        edit({ folders: removeFolder(folders, items, folder.id) });
        toast.success("Folder deleted");
      } else if (folder && modal === "Move folder") {
        const next = putFolder(folders, {
          ...folder,
          parentId: value || null,
          position:
            folder.parentId === (value || null) ? folder.position : undefined,
        });
        edit({ folders: next });
        reveal(folder.id, next);
      } else if (dialogRequest && modal === "Delete request") {
        pending.get(dialogRequest.id)?.abort();
        const next = items.filter((x) => x !== dialogRequest);
        // Response bodies can be large. Undo restores the request definition only.
        const nextAnswers = { ...answers };
        const nextPanels = { ...panels };
        delete nextAnswers[dialogRequest.id];
        delete nextPanels[dialogRequest.id];
        setPanels(nextPanels);
        set({ project: { ...project, requests: next }, answers: nextAnswers });
        setTabs((t) => dismiss(t, dialogRequest.id));
        if (dialogRequest.id === active) {
          if (next.length) select(previous ?? next[0]);
          else set({ active: "" });
        }
        const tab = tabs.order.indexOf(dialogRequest.id);
        deleted({
          kind: "request",
          item: dialogRequest,
          position: positionOf(items, dialogRequest, (r) => r.id),
          tab,
          pinned: tab >= 0 && tab < tabs.pinned,
          active: dialogRequest.id === active,
        });
      } else if (dialogRequest && modal === "Move request") {
        change(
          {
            folderId: value || null,
            position:
              dialogRequest.folderId === (value || null)
                ? dialogRequest.position
                : undefined,
          },
          dialogRequest,
        );
        reveal(value || null);
        search("");
        toast.success("Request moved");
      }
      open("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  }
  const formatted = useMemo(
    () => (answer ? (raw ? answer.body : pretty(answer.body, indent)) : ""),
    [answer, raw, indent],
  );
  function change(data: Partial<Req>, item = r) {
    edit({ requests: items.map((x) => (x === item ? { ...x, ...data } : x)) });
  }
  function select(x: Req) {
    set({ active: x.id });
    setMobileMenu(false);
    setSettings(false);
    setTabs((t) => visit(t, x.id));
    reveal(x.folderId);
    open("");
  }
  function focusUrl() {
    const field = document.querySelector<HTMLInputElement>(".url-field input");
    field?.focus();
    field?.select();
  }
  function add(folderId: string | null = r ? r.folderId : null) {
    const x = request(folderId);
    const taken = new Set(
      items.filter((r) => r.folderId === folderId).map((r) => r.name),
    );
    for (let i = 2; taken.has(x.name); i++) x.name = "Untitled " + i;
    edit({ requests: [...items, x] });
    select(x);
    search("");
    requestAnimationFrame(() => {
      if (folderId === null)
        document
          .querySelector('[data-request-id="' + x.id + '"]')
          ?.scrollIntoView({ block: "nearest" });
      focusUrl();
    });
  }
  const [pending, setPending] = useState(
    () => new Map<string, AbortController>(),
  );
  const sending = pending.get(active);
  const mutation = useMutation({
    networkMode: "always",
    mutationFn: ({ item, signal }: { item: Req; signal: AbortSignal }) =>
      send(item, signal),
    gcTime: 0,
  });
  function run() {
    if (r) void sendRequest(r);
  }
  async function sendRequest(item: Req) {
    if (lab) return toast("UI prototype · No request sent");
    if (pending.has(item.id))
      return notify("This request is already in progress");
    if (!item.url) return notify("Enter a URL");
    const controller = new AbortController();
    const { signal } = controller;
    try {
      const resolved = resolveRequest(item, values);
      preloadEditor();
      setPending((current) => new Map(current).set(item.id, controller));
      const data = await mutation.mutateAsync({ item: resolved, signal });
      if (signal.aborted || session !== useProject.getState().session) return;
      set((s) => ({ answers: { ...s.answers, [item.id]: data } }));
      updatePanel(item.id, { view: "Body" });
      if (item.id !== useProject.getState().active)
        toast(item.name + " · " + data.status + " " + data.reason);
    } catch (error) {
      if (!signal.aborted && session === useProject.getState().session) {
        set((s) => {
          const answers = { ...s.answers };
          delete answers[item.id];
          return { answers };
        });
        notify(error instanceof Error ? error.message : String(error));
      }
    } finally {
      setPending((current) => {
        if (current.get(item.id) !== controller) return current;
        const next = new Map(current);
        next.delete(item.id);
        return next;
      });
    }
  }
  async function projectFile(
    mode: "open" | "request" | "all" | Set<string> = "open",
  ) {
    if (saving.current || (mode === "request" && !r)) return;
    saving.current = true;
    const save = mode !== "open";
    const selected =
      mode instanceof Set
        ? mode
        : mode === "request"
          ? new Set([active])
          : null;
    const next = selected
      ? commitRequests(project, baseline, selected)
      : project;
    const message = !selected
      ? "Project saved"
      : selected.size === 1
        ? "Request saved"
        : selected.size + " requests saved";
    try {
      if (!desktop) {
        if (save) {
          if (!lab) {
            downloadProject(next);
            writeLocal({ ...recovery, saved: next });
          }
          set({ saved: next });
          toast.success(lab ? "Saved for this preview only" : message);
          return true;
        }
        const imported = await uploadProject();
        if (imported && (await flush())) {
          if (newWindow) await launchProject(imported);
          else load(imported);
        }
        return;
      }
      let root = path;
      if (!root || !save) {
        const data = await choose();
        if (!data) return;
        if (!save) {
          if (data.path === path || !(await flush())) return;
          const item = recentProjects().find((p) => p.path === data.path);
          if (item && (await invoke("focus_project", { slot: item.slot })))
            return;
          const previous = item ? await recover(item.slot) : null;
          if (newWindow) {
            if (previous?.path === data.path && item)
              await openSeparate(item.slot);
            else await launchProject(data.project, data.path);
            return;
          }
          if (previous?.path === data.path)
            load(previous.project, data.path, false, previous);
          else load(data.project, data.path);
          return;
        }
        root = data.path;
        if (
          data.exists &&
          !(await confirm("Replace the project saved in this folder?"))
        )
          return;
      }
      await flush();
      await invoke("save", { path: root, project: next });
      if (useProject.getState().session !== session) return;
      set({ path: root, saved: next });
      toast.success(message);
      return true;
    } catch (e) {
      toast.error(String(e));
    } finally {
      saving.current = false;
    }
  }
  function find() {
    show("Body");
    requestAnimationFrame(() =>
      window.dispatchEvent(new Event("find-response")),
    );
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        (closing || managing || archive) &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "s"
      )
        e.preventDefault();
      if (modal || closing || managing || archive || blank) return;
      if (renaming) {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s")
          e.preventDefault();
        return;
      }
      if (e.key === "Escape") {
        setSettings(false);
        setMobileMenu(false);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === ",") {
        e.preventDefault();
        openSettings();
        return;
      }
      if (settings && workbench && e.key.toLowerCase() !== "k") return;
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.isComposing) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (
        !settings &&
        (key === "t" ||
          (!e.shiftKey && (key === "w" || key === "l" || /^[1-9]$/.test(key))))
      ) {
        e.preventDefault();
        e.stopPropagation();
        if (e.repeat || saving.current) return;
        if (key === "t") {
          if (e.shiftKey) reopen?.();
          else add();
        } else if (key === "w") {
          if (r) closeTab(active, "one");
        } else if (key === "l") {
          if (r) focusUrl();
        } else {
          const tab =
            visible[key === "9" ? visible.length - 1 : Number(key) - 1];
          if (tab) select(tab);
        }
        return;
      }
      const actions: Record<string, () => void> = {
        k: () => open("Commands"),
        ...(previous ? { Tab: () => select(previous) } : {}),
        s: () => projectFile(e.shiftKey ? "all" : "request"),
        Enter: run,
        b: toggleSidebar,
        ...(answer &&
        !(e.target instanceof Element && e.target.closest(".body-editor"))
          ? { f: find }
          : {}),
      };
      const action = actions[key];
      if (action) {
        e.preventDefault();
        e.stopPropagation();
        action();
      }
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });

  function requestCommands(item: Req, background = false) {
    return {
      "Rename request": () =>
        rename({ kind: background ? "request" : "tab", id: item.id }),
      "Move request": () => manage("Move request", item.id),
      "Delete request": () => manage("Delete request", item.id),
      "Send request": () => sendRequest(item),
      "Duplicate request": () => {
        const copy = {
          ...item,
          id: crypto.randomUUID(),
          position: undefined,
          name: item.name + " copy",
        };
        edit({ requests: [...items, copy] });
        if (background) toast.success("Request duplicated");
        else select(copy);
      },
    };
  }
  const commands: Record<string, () => void> = {
    "New request": () => add(),
    ...(previous
      ? {
          "Previous request": () => select(previous),
          "Close other tabs": () => closeTab(active, "others"),
        }
      : {}),
    ...(r
      ? {
          "Focus URL": focusUrl,
          "Close tab": () => closeTab(active, "one"),
          "Close all tabs": () => closeTab(active, "all"),
        }
      : {}),
    ...(reopen ? { "Reopen closed tab": reopen } : {}),
    "Manage Environments": () => manageVariables(true),
    "New project": () => (lab ? lab.launch("new") : manage("New project")),
    "Rename project": () => rename({ kind: "project", id: project.id }),
    "New folder": () => manage("New folder"),
    ...(r ? requestCommands(r) : {}),
    "Open project": () =>
      lab
        ? requestAnimationFrame(() =>
            document.querySelector<HTMLButtonElement>(".lab-trigger")?.click(),
          )
        : projectFile(),
    ...(!lab && {
      "Export Project": () => setArchive("Export Project"),
      "Export All Projects": () => setArchive("Export All Projects"),
      Import: () => setArchive("Import"),
    }),
    "Save all": () => projectFile("all"),
    ...(r ? { "Save request": () => projectFile("request") } : {}),
    "Toggle sidebar": toggleSidebar,
    "Switch layout": () => layout(!side),
    Appearance: openSettings,
    [workbench ? "Switch to Studio" : "Switch to Workbench"]: () =>
      switchUI(!workbench),
    "Editor settings": () => {
      startAt("Editor");
      setSettings(true);
      setMobileMenu(false);
    },
    "Keyboard shortcuts": () => {
      startAt("Shortcuts");
      setSettings(true);
      setMobileMenu(false);
    },
    "About Just Request": () => open("About"),
  };
  const transfer = archive && (
    <ArchiveDialog
      action={archive}
      current={recovery}
      settings={{ prefs, workbench }}
      close={() => setArchive(undefined)}
      flush={flush}
      loaded={(s, settings) => {
        if (settings) {
          savePrefs(settings.prefs);
          localStorage.prefs = JSON.stringify(settings.prefs);
          switchUI(settings.workbench);
        }
        load(s.project, s.path, false, s);
      }}
    />
  );
  if (blank)
    return (
      <div
        className={"app studio " + (light ? "light" : "")}
        style={{ "--chosen": accent } as React.CSSProperties}
      >
        <header data-tauri-drag-region={titlebar ? "deep" : undefined}>
          <div className="lab-brand signature">
            <img
              className="app-logo"
              src={logo}
              width={18}
              height={18}
              alt=""
            />
            <span>Just Request</span>
          </div>
          <div className="flex-1" />
          {titlebar && <WindowControls />}
        </header>
        <div className="project-start">
          <h2>Get started</h2>
          <button onClick={commands["New project"]}>
            <PanelsTopLeft />
            New project
          </button>
          <button onClick={commands["Open project"]}>
            <Folder />
            Open project…
          </button>
          <button onClick={commands.Import}>Import…</button>
          {recentProjects().length > 0 && <h3>Recent projects</h3>}
          {recentProjects()
            .slice(0, 5)
            .map((item) => (
              <button
                key={item.slot}
                title={item.path}
                onClick={() => switchProject(item)}
              >
                <span className="truncate">{item.name}</span>
              </button>
            ))}
        </div>
        <div id="overlays" ref={overlays} />
        {transfer}
        <RequestDialog
          modal={modal}
          close={() => open("")}
          commands={commands}
          items={[]}
          select={select}
          project={project}
          submit={submit}
          r={undefined}
          folder={undefined}
        />
        <Toaster theme={light ? "light" : "dark"} />
      </div>
    );
  const tint =
    !lab &&
    environmentColor(
      project.bindings?.environments.find((e) => e.id === environment),
    );
  const strip = (
    <RequestTabs
      reveal={revealRequest}
      visible={visible}
      dirty={dirty}
      pinned={tabs.pinned}
      pin={(id) => setTabs((t) => togglePin(t, id))}
      folders={folders}
      reorder={(order) => setTabs((t) => ({ ...t, order }))}
      active={active}
      select={select}
      close={closeTab}
      reopen={reopen}
      add={() => add()}
      rename={(id) => rename({ kind: "tab", id })}
    />
  );
  return (
    <div
      className={[
        "app",
        light ? "light" : "",
        workbench ? "workbench" : "studio",
        prefs.sidebar === "right" ? "sidebar-right" : "",
        mobileMenu ? "navigation-open" : "",
      ].join(" ")}
      style={
        {
          "--chosen": accent,
          "--on-chosen": contrast,
          "--readable":
            !light && luminance < 0.22
              ? "color-mix(in srgb,var(--chosen) 50%,white)"
              : undefined,
        } as React.CSSProperties
      }
    >
      <RenameContext.Provider
        value={{ target: renaming, finish: finishRename }}
      >
        <header
          data-tauri-drag-region={titlebar ? "deep" : undefined}
          style={
            tint
              ? {
                  backgroundImage: `linear-gradient(90deg, ${tint}22, transparent 62%)`,
                }
              : undefined
          }
        >
          {lab && (
            <ChevronsRight
              className="app-logo"
              role="img"
              aria-label="Just Request"
            />
          )}
          {lab ? (
            <lab.Selector
              name={project.name}
              commands={commands}
              variant={design}
            />
          ) : (
            <>
              <ProjectMenu
                slot={slot}
                name={project.name}
                commands={commands}
                select={switchProject}
              />
              <div className="lab-brand signature" data-layout="d">
                <img
                  className="app-logo"
                  src={logo}
                  width={18}
                  height={18}
                  alt=""
                />
                <span>Just Request</span>
              </div>
            </>
          )}
          <div className="flex-1" />
          <EnvironmentPicker
            shortcut={!!lab && !("initialEnvironment" in lab)}
            bindings={project.bindings}
            id={environment}
            select={setEnvironment}
            manage={() => manageVariables(true)}
            dirty={bindingsChanged}
          />
          <button title="Switch layout" onClick={commands["Switch layout"]}>
            {split ? <Rows2 /> : <Columns2 />}
          </button>
          <button title="Toggle sidebar" onClick={toggleSidebar}>
            {prefs.sidebar === "right" ? <PanelRight /> : <PanelLeft />}
          </button>
          <button
            title="Settings"
            aria-pressed={settings}
            onClick={openSettings}
          >
            <Settings />
          </button>
          {titlebar && <WindowControls />}
        </header>
        <VariablesContext.Provider value={values}>
          <div className="shell flex flex-1 min-h-0">
            {mobileMenu && (
              <button
                className="scrim"
                aria-label="Close navigation"
                onClick={() => setMobileMenu(false)}
              />
            )}
            {(!hidden || mobileMenu) && (
              <Sidebar
                toolbar={
                  <Toolbar
                    variant={design}
                    commands={commands}
                    filter={filter}
                    search={search}
                    collapse={() => expand([])}
                    expandAll={() => expand(folders.map((f) => f.id))}
                    revealActive={r ? () => revealRequest(r) : undefined}
                  />
                }
                footer={
                  lab && <lab.Switcher variant={design} choose={chooseDesign} />
                }
                side={prefs.sidebar}
                width={prefs.sidebarWidth}
                onResize={(sidebarWidth) => patch({ sidebarWidth })}
                key={session}
                project={project}
                active={active}
                commit={(change, destination) => {
                  edit(change);
                  if (destination) reveal(destination);
                }}
                manage={manage}
                requestCommands={(item) => requestCommands(item, true)}
                commands={commands}
                filter={filter}
                search={search}
                expanded={expanded}
                expand={expand}
                add={add}
                select={select}
              />
            )}
            <main inert={settings && workbench}>
              {!r && items.length ? (
                <div className="empty-response empty-tabs">
                  <PanelsTopLeft />
                  <b>No open tabs</b>
                  <span>
                    Choose a request from the sidebar
                    {!lab && (
                      <>
                        {" "}
                        or press <kbd>Ctrl K</kbd>
                      </>
                    )}
                    .
                  </span>
                  {reopen && (
                    <button className="primary" onClick={reopen}>
                      <RotateCcw />
                      Reopen closed tab
                    </button>
                  )}
                  <button onClick={() => add()}>New request</button>
                  <button onClick={commands["Save all"]}>
                    <Save />
                    Save all{changed ? " •" : ""}
                  </button>
                </div>
              ) : !r ? (
                <div className="empty-response">
                  <Folder />
                  <b>{project.name}</b>
                  <button className="primary" onClick={() => add()}>
                    New request
                  </button>
                  <button onClick={commands["New folder"]}>
                    {folders.length ? "New folder" : "Create first folder"}
                  </button>
                  <button onClick={commands["Save all"]}>Save all</button>
                </div>
              ) : (
                <>
                  {strip}
                  <RequestPanes
                    split={split}
                    preferred={prefs[paneKey]}
                    onResize={(size) => patch({ [paneKey]: size })}
                  >
                    <RequestPanel
                      r={r}
                      active={active}
                      pane={pane}
                      tab={tab}
                      change={change}
                      editor={editor}
                    >
                      <div className="address">
                        <div>
                          <MethodSelect
                            value={r.method}
                            onChange={(method) => change({ method })}
                          />
                          <UrlInput
                            key={active}
                            environment={project.bindings?.environments.find(
                              (e) => e.id === environment,
                            )}
                            saveVariable={(scope, variable) =>
                              set((state) => {
                                if (state.session !== session) return state;
                                const project = state.project;
                                return {
                                  project: {
                                    ...project,
                                    bindings: defineVariable(
                                      project.bindings,
                                      scope,
                                      variable,
                                    ),
                                  },
                                };
                              })
                            }
                            value={r.url}
                            run={run}
                            update={(url) =>
                              change({
                                url,
                                params: parse(
                                  url,
                                  r.params,
                                  baseline.get(r.id)?.params,
                                ),
                              })
                            }
                          />
                        </div>
                        <Button
                          className={sending ? "send cancel" : "send primary"}
                          size="icon"
                          title={
                            sending
                              ? "Cancel request"
                              : "Send request (Ctrl+Enter)"
                          }
                          aria-label={
                            sending ? "Cancel request" : "Send request"
                          }
                          onClick={sending ? () => sending.abort() : run}
                        >
                          {sending ? <X /> : <SendHorizontal />}
                        </Button>
                      </div>
                    </RequestPanel>
                    <ResponsePanel
                      answer={answer}
                      active={active}
                      view={view}
                      show={show}
                      editor={editor}
                      raw={raw}
                      toggle={toggle}
                      soft={(v) => patch({ wrap: v })}
                      find={find}
                      notify={notify}
                      formatted={formatted}
                    />
                  </RequestPanes>
                </>
              )}
            </main>
            {settings && (
              <Preferences
                key={startPage}
                initial={startPage}
                page={workbench}
                prefs={prefs}
                editor={editor}
                patch={patch}
                accent={accent}
                split={side}
                layout={layout}
                close={() => setSettings(false)}
                reset={() => {
                  patch({}, true);
                  toast.success("Defaults restored");
                }}
              />
            )}
          </div>
        </VariablesContext.Provider>
      </RenameContext.Provider>
      {managing && (
        <VariablesDialog
          restoreRef={restoreEditor}
          deleted={deleted}
          bindings={project.bindings}
          active={environment}
          close={() => manageVariables(false)}
          apply={(bindings, id) => {
            stageBindings(bindings);
            edit({ bindings });
            setEnvironment(id);
          }}
        />
      )}
      <div id="overlays" ref={overlays} />
      {transfer}
      {closing && (
        <CloseTabsDialog
          requests={closing.requests}
          saved={baseline}
          cancel={() => setClosing(null)}
          discard={discardAndClose}
          save={async () => {
            if (await projectFile(new Set(closing.requests.map((x) => x.id))))
              finishClose(closing.next);
          }}
        />
      )}
      <RequestDialog
        modal={modal}
        close={() => open("")}
        commands={commands}
        items={items}
        select={select}
        r={dialogRequest}
        project={project}
        folder={folder}
        submit={submit}
      />
      <Toaster
        theme={light ? "light" : "dark"}
        position="bottom-right"
        offset={18}
        closeButton
        duration={2900}
        toastOptions={{ className: "notice" }}
      />
    </div>
  );
}
async function boot() {
  const prototype =
    (import.meta.env.MODE === "pages" || import.meta.env.DEV) && !desktop
      ? new URLSearchParams(location.search).get("prototype")
      : null;
  const lab =
    prototype && ["d", "e", "f"].includes(prototype)
      ? await import("./prototypes/headers")
      : prototype && ["a", "b", "c"].includes(prototype)
        ? await import("./prototypes/projects")
        : undefined;
  let initial: Session | null = null;
  try {
    if (
      !lab &&
      !(desktop && getCurrentWindow().label.startsWith("project-blank-"))
    )
      initial = await recover();
    if (initial)
      set({
        project: initial.project,
        saved: initial.saved,
        path: initial.path,
        active: initial.tabs.history[0] ?? "",
        answers: {},
      });
  } catch (error) {
    toast.error(
      "Could not read the previous session." +
        (typeof error === "string" ? " " + error : ""),
      { duration: Infinity },
    );
  }
  const titlebar = desktop && !(await getCurrentWindow().isDecorated());
  createRoot(document.getElementById("root")!).render(
    <QueryClientProvider client={new QueryClient()}>
      <App lab={lab} initial={initial} titlebar={titlebar} />
    </QueryClientProvider>,
  );
}
void boot();
