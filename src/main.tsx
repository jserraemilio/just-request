import "@fontsource-variable/inter/index.css";
import "./style.css";
import { useState, useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
} from "@tanstack/react-query";
import { startSession, visit, dismiss } from "./recent";
import { RequestTabs } from "./ui/RequestTabs";
import { RequestDialog } from "./ui/RequestDialog";
import { Preferences, type Prefs } from "./ui/Preferences";
import { RequestActions } from "./ui/RequestActions";
import { Toaster, toast } from "sonner";
import "./ui/shell.css";
import { Button } from "./ui/button";

import { MethodSelect } from "./ui/MethodSelect";
import {
  ChevronsRight,
  Search,
  Settings,
  ChevronRight,
  Folder,
  PanelLeft,
  Columns2,
  SendHorizontal,
  LoaderCircle,
  Save,
  Rows2,
  Keyboard,
} from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { request, parse, type Req } from "./model";
import { choose, desktop, send, set, useWorkspace } from "./store";
import { Sidebar } from "./ui/Sidebar";
import { RequestPanel } from "./ui/RequestPanel";
import { ResponsePanel } from "./ui/ResponsePanel";
function pretty(text: string) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
function App() {
  const { items, active, path, changed, answers } = useWorkspace();
  const r = items.find((x) => x.id === active)!,
    answer = answers[active];
  const [filter, search] = useState(""),
    [expanded, expand] = useState(["Users", "Products"]),
    [modal, open] = useState(""),
    [settings, setSettings] = useState(false),
    [raw, toggle] = useState(false);
  useEffect(() => {
    if (!desktop) return;
    const off = import("@tauri-apps/api/window").then(({ getCurrentWindow }) =>
      getCurrentWindow().onCloseRequested(async (e) => {
        if (
          useWorkspace.getState().changed &&
          !(await confirm("Close without saving workspace changes?"))
        )
          e.preventDefault();
      }),
    );
    return () => {
      off.then((dispose) => dispose());
    };
  }, []);
  const [prefs, savePrefs] = useState<Prefs>(() =>
    JSON.parse(localStorage.prefs || "{}"),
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
  const [tabs, setTabs] = useState(() => startSession(active));
  const [panels, setPanels] = useState<
    Record<string, { pane?: string; view?: string }>
  >({});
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
  function closeTab(item: Req) {
    if (visible.length < 2) return;
    setTabs((t) => dismiss(t, item.id));
    if (item.id === active && previous) select(previous);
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
  const { hidden, wrap = true } = prefs;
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
  const ratioKey = workbench ? "workbenchRatio" : "studioRatio";
  const [ratio, resize] = useState<number | undefined>(prefs[ratioKey]);
  function patch(data: Prefs, reset = false) {
    const next = reset ? {} : { ...prefs, ...data };
    savePrefs(next);
    localStorage.prefs = JSON.stringify(next);
  }
  function layout(value: boolean) {
    resize(undefined);
    patch({
      [workbench ? "workbenchSplit" : "studioSplit"]: value,
      [ratioKey]: undefined,
    });
  }
  function switchUI(next: boolean) {
    variant(next);
    resize(prefs[next ? "workbenchRatio" : "studioRatio"]);
    if (desktop) localStorage.interface = next ? "workbench" : "studio";
    else history.replaceState(null, "", next ? "?ui=workbench" : "?ui=studio");
  }
  const openSettings = () => {
    startAt("Appearance");
    setSettings((v) => !v);
    setMobileMenu(false);
  };
  function toggleSidebar() {
    if (innerWidth <= 720) setMobileMenu(!mobileMenu);
    else patch({ hidden: !hidden });
  }
  function notify(text: string) {
    if (text === "Copied" || text === "Workspace saved") toast.success(text);
    else toast.error(text);
  }
  function submit(name: string) {
    if (modal === "Delete request") {
      const next = items.filter((x) => x !== r);
      if (!next.length) next.push(request("Requests"));
      set({ items: next, changed: true });
      setTabs((t) => dismiss(t, active));
      select(previous ?? next[0]);
      toast.success("Request deleted");
    } else if (modal === "New collection") {
      add(name);
      toast.success("Collection created");
    } else if (modal === "Rename request") {
      change({ name });
      toast.success("Request renamed");
    } else {
      change({ group: name });
      expand([...expanded, name]);
      toast.success("Request moved");
    }
    open("");
  }
  function drag(e: React.PointerEvent<HTMLDivElement>) {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.parentElement!.getBoundingClientRect();
    const horizontal = split && window.innerWidth > 950;
    resize(
      Math.min(
        78,
        Math.max(
          20,
          100 *
            (horizontal
              ? (e.clientX - box.x) / box.width
              : (e.clientY - box.y) / box.height),
        ),
      ),
    );
  }
  const formatted = useMemo(
    () => (answer ? (raw ? answer.body : pretty(answer.body)) : ""),
    [answer, raw],
  );
  function change(data: Partial<Req>) {
    set({
      items: items.map((x) => (x === r ? { ...x, ...data } : x)),
      changed: true,
    });
  }
  function select(x: Req) {
    set({ active: x.id });
    setMobileMenu(false);
    setSettings(false);
    setTabs((t) => visit(t, x.id));
    if (!expanded.includes(x.group)) expand([...expanded, x.group]);
    open("");
  }
  function add(group = r.group) {
    const x = request(group);
    set({ items: [...items, x], changed: true });
    select(x);
    search("");
  }
  const mutation = useMutation({
    mutationFn: send,
    gcTime: 0,
    onSuccess: (data, x) => {
      set((s) => ({ answers: { ...s.answers, [x.id]: data } }));
      updatePanel(x.id, { view: "Body" });
    },
    onError: (e) => notify(String(e)),
  });
  function run() {
    if (!mutation.isPending && r.url) mutation.mutate(r);
    else if (!r.url) notify("Enter a URL");
  }
  async function workspace(save = false) {
    try {
      if (!desktop) {
        notify("Disk workspaces are available in the desktop app");
        return;
      }
      if (!save && changed && !(await confirm("Discard unsaved changes?")))
        return;
      let root = path;
      if (!root || !save) {
        const data = await choose();
        if (!data) return;
        root = data.path;
        if (!save) {
          const list = data.items.length ? data.items : [request("Requests")];
          set({ items: list, path: root, answers: {}, changed: false });
          setTabs(startSession(list[0].id));
          setPanels({});
          select(list[0]);
          return;
        }
        if (
          data.items.length &&
          !(await confirm("Replace the requests in this workspace?"))
        )
          return;
      }
      await invoke("save", { path: root, items });
      if (useWorkspace.getState().items === items)
        set({ path: root, changed: false });
      notify("Workspace saved");
    } catch (e) {
      notify(String(e));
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
      if (modal) return;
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
      if (!(e.ctrlKey || e.metaKey)) return;
      const actions: Record<string, () => void> = {
        k: () => open("Commands"),
        ...(previous ? { Tab: () => select(previous) } : {}),
        s: () => workspace(true),
        Enter: run,
        b: toggleSidebar,
        ...(answer ? { f: find } : {}),
      };
      const action = actions[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (action) {
        e.preventDefault();
        e.stopPropagation();
        action();
      }
    }
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  const groups = [...new Set(items.map((x) => x.group))];
  const commands: Record<string, () => void> = {
    "New request": () => add(),
    ...(previous
      ? {
          "Previous request": () => select(previous),
          "Close other tabs": () => setTabs(startSession(active)),
        }
      : {}),
    "New collection": () => open("New collection"),
    "Rename request": () => open("Rename request"),
    "Move to collection": () => open("Move to collection"),
    "Duplicate request": () => {
      const x = { ...r, id: crypto.randomUUID(), name: r.name + " copy" };
      set({ items: [...items, x], changed: true });
      select(x);
    },
    "Delete request": () => open("Delete request"),
    "Send request": run,
    "Open workspace": () => workspace(),
    "Save workspace": () => workspace(true),
    "Toggle sidebar": toggleSidebar,
    "Switch layout": () => layout(!side),
    Appearance: openSettings,
    [workbench ? "Switch to Studio" : "Switch to Workbench"]: () =>
      switchUI(!workbench),
    "Keyboard shortcuts": () => {
      startAt("Shortcuts");
      setSettings(true);
      setMobileMenu(false);
    },
    "About Just Request": () => open("About"),
  };
  const strip = (
    <RequestTabs
      visible={visible}
      active={active}
      select={select}
      close={closeTab}
      add={() => add()}
      rename={commands["Rename request"]}
    />
  );
  return (
    <div
      className={[
        "app",
        light ? "light" : "",
        workbench ? "workbench" : "studio",
        prefs.compact ? "compact" : "",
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
      <header>
        <strong>
          <ChevronsRight />
          Just Request
        </strong>
        <button title="Toggle sidebar" onClick={toggleSidebar}>
          <PanelLeft />
        </button>
        <button className="palette" onClick={() => open("Commands")}>
          <Search />
          <span>Search or run a command…</span>
          <kbd>Ctrl K</kbd>
        </button>
        <div className="flex-1" />
        <button title="Switch layout" onClick={commands["Switch layout"]}>
          {split ? <Rows2 /> : <Columns2 />}
        </button>
        <button title="Settings" aria-pressed={settings} onClick={openSettings}>
          <Settings />
        </button>
      </header>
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
            path={path}
            commands={commands}
            filter={filter}
            search={search}
            groups={groups}
            items={items}
            expanded={expanded}
            expand={expand}
            add={add}
            select={select}
            r={r}
          />
        )}
        <main inert={settings && workbench}>
          {workbench && strip}
          <div className="crumb">
            {!workbench && visible.length > 1 ? (
              strip
            ) : (
              <>
                <Folder />
                <span title={r.group} className="truncate">
                  {r.group}
                </span>
                <ChevronRight />
                <button
                  className="request-name"
                  onClick={commands["Rename request"]}
                >
                  <span className="truncate">{r.name}</span>
                </button>
                <div className="flex-1" />
              </>
            )}
            <button className="save" onClick={commands["Save workspace"]}>
              <Save />
              Save{changed ? " •" : ""}
            </button>
            <RequestActions commands={commands} />
          </div>
          <div className="address">
            <div>
              <MethodSelect
                value={r.method}
                onChange={(method) => change({ method })}
              />
              <input
                placeholder="Enter request URL"
                value={r.url}
                onKeyDown={(e) => {
                  if (e.key === "Enter") run();
                }}
                onChange={(e) =>
                  change({
                    url: e.target.value,
                    params: parse(e.target.value, r.params),
                  })
                }
              />
            </div>
            <Button
              className="primary send"
              size="icon"
              title="Send request (Ctrl+Enter)"
              aria-label={
                mutation.isPending ? "Sending request" : "Send request"
              }
              aria-busy={mutation.isPending}
              disabled={mutation.isPending}
              onClick={run}
            >
              {mutation.isPending ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <SendHorizontal />
              )}
            </Button>
          </div>
          <div className={"panes " + (split ? "split" : "")}>
            <RequestPanel
              r={r}
              active={active}
              pane={pane}
              tab={tab}
              change={change}
              ratio={ratio}
              light={light}
              wrap={wrap}
            />
            <div
              className="grip"
              role="separator"
              title="Drag to resize"
              onPointerDown={(e) =>
                e.currentTarget.setPointerCapture(e.pointerId)
              }
              onPointerMove={drag}
              onPointerUp={() => patch({ [ratioKey]: ratio })}
            />
            <ResponsePanel
              answer={answer}
              active={active}
              view={view}
              show={show}
              light={light}
              wrap={wrap}
              raw={raw}
              toggle={toggle}
              soft={(v) => patch({ wrap: v })}
              find={find}
              notify={notify}
              formatted={formatted}
            />
          </div>
        </main>
        {settings && (
          <Preferences
            key={startPage}
            initial={startPage}
            page={workbench}
            prefs={prefs}
            patch={patch}
            accent={accent}
            split={side}
            layout={layout}
            close={() => setSettings(false)}
            reset={() => {
              resize(undefined);
              patch({}, true);
              toast.success("Defaults restored");
            }}
          />
        )}
      </div>
      <footer>
        <span className="connection">
          <i />
          {desktop ? path || "Local workspace" : "Simulated responses"}
        </span>
        <button
          className="keyboard-hint"
          onClick={run}
          disabled={mutation.isPending || (settings && workbench)}
        >
          <Keyboard />
          Ctrl ↵ &nbsp; Send request
        </button>
      </footer>
      <div id="overlays" />
      <RequestDialog
        modal={modal}
        close={() => open("")}
        commands={commands}
        items={items}
        select={select}
        r={r}
        groups={groups}
        submit={submit}
      />
      <Toaster
        theme={light ? "light" : "dark"}
        position="bottom-right"
        offset={48}
        closeButton
        duration={2900}
        toastOptions={{ className: "notice" }}
      />
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient()}>
    <App />
  </QueryClientProvider>,
);
