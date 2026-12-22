import "@fontsource-variable/inter/index.css";
import "./style.css";
import { useState, useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  QueryClient,
  QueryClientProvider,
  useMutation,
} from "@tanstack/react-query";
import { Palette } from "./ui/Palette";
import { Button } from "./ui/button";
import { Dialog } from "@base-ui/react/dialog";
import { MethodSelect } from "./ui/MethodSelect";
import {
  ChevronsRight,
  Search,
  Settings2,
  ChevronRight,
  Folder,
  PanelLeft,
  Columns2,
  SendHorizontal,
  LoaderCircle,
  Save,
  Ellipsis,
  Check,
  Sun,
  Moon,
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
    [pane, tab] = useState("Params"),
    [view, show] = useState("Body"),
    [modal, open] = useState(""),
    [message, notify] = useState(""),
    [raw, toggle] = useState(false),
    [wrap, soft] = useState(true);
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
  const [prefs, savePrefs] = useState(() =>
    JSON.parse(localStorage.prefs || "{}"),
  );
  function pref(k: string, v: unknown) {
    const next = { ...prefs, [k]: v };
    savePrefs(next);
    localStorage.prefs = JSON.stringify(next);
  }
  const { light, split, hidden, accent } = prefs;
  const [ratio, resize] = useState<number | undefined>(prefs.ratio);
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
    notify("");
    set({ active: x.id });
    if (!expanded.includes(x.group)) expand([...expanded, x.group]);
    show("Body");
    open("");
  }
  function add(group = r.group) {
    const x = request(group);
    set({ items: [...items, x], changed: true });
    select(x);
    search("");
    tab("Params");
  }
  const mutation = useMutation({
    mutationFn: send,
    gcTime: 0,
    onSuccess: (data, x) => {
      set((s) => ({ answers: { ...s.answers, [x.id]: data } }));
      show("Body");
    },
    onError: (e) => notify(String(e)),
  });
  function run() {
    notify("");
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
    if (message) {
      const t = setTimeout(() => notify(""), 6000);
      return () => clearTimeout(t);
    }
  }, [message]);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (modal) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const actions: Record<string, () => void> = {
        k: () => open("Commands"),
        s: () => workspace(true),
        Enter: run,
        b: () => pref("hidden", !hidden),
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
    "Toggle sidebar": () => pref("hidden", !hidden),
    "Switch layout": () => pref("split", !split),
    Appearance: () => open("Settings"),
    "About Just Request": () => open("About"),
  };
  return (
    <div
      className={light ? "app light" : "app"}
      style={{ "--accent": accent } as React.CSSProperties}
    >
      <header>
        <strong>
          <ChevronsRight />
          Just Request
        </strong>
        <button title="Toggle sidebar" onClick={commands["Toggle sidebar"]}>
          <PanelLeft />
        </button>
        <button className="palette" onClick={() => open("Commands")}>
          <Search />
          Search or run a command…<kbd>Ctrl K</kbd>
        </button>
        <button title="Switch layout" onClick={commands["Switch layout"]}>
          <Columns2 />
        </button>
        <button title="Settings" onClick={commands.Appearance}>
          <Settings2 />
        </button>
      </header>
      <div className="flex flex-1 min-h-0">
        {!hidden && (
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
        <main>
          <div className="crumb">
            <Folder />
            <span title={r.group} className="truncate">
              {r.group}
            </span>
            <ChevronRight />
            <button onClick={commands["Rename request"]}>
              <span className="truncate">{r.name}</span>
            </button>
            <div className="flex-1" />
            <button onClick={commands["Save workspace"]}>
              <Save />
              Save{changed ? " •" : ""}
            </button>
            <button title="Request actions" onClick={() => open("Commands")}>
              <Ellipsis />
            </button>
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
              onPointerUp={() => pref("ratio", ratio)}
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
              soft={soft}
              find={find}
              notify={notify}
              formatted={formatted}
            />
          </div>
        </main>
      </div>
      <footer>
        <Check />
        {desktop
          ? path || "Choose a workspace to save"
          : "Web preview · Simulated responses"}
        <div className="flex-1" />
        Ctrl ↵ &nbsp; Send request
      </footer>
      <div id="overlays" />{" "}
      <Dialog.Root open={!!modal} onOpenChange={() => open("")}>
        <Dialog.Portal container={document.getElementById("overlays")}>
          <Dialog.Backdrop className="backdrop" />
          <Dialog.Popup className="app-dialog" aria-describedby={undefined}>
            <Dialog.Title>Just Request · {modal}</Dialog.Title>
            {modal === "Commands" ? (
              <Palette
                commands={commands}
                items={items}
                select={select}
                close={() => open("")}
              />
            ) : modal === "Settings" ? (
              <>
                <button onClick={() => pref("light", !light)}>
                  {light ? <Moon /> : <Sun />}Switch theme
                </button>
                <button onClick={commands["Switch layout"]}>
                  <Columns2 />
                  Switch layout
                </button>
                <label>
                  Accent
                  <input
                    type="color"
                    value={accent || "#ab96ff"}
                    onChange={(e) => pref("accent", e.target.value)}
                  />
                </label>
              </>
            ) : modal === "About" ? (
              "Just Request 0.1.0 · Tauri + React"
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = String(
                    new FormData(e.currentTarget).get("name"),
                  ).trim();
                  if (modal === "Delete request") {
                    const next = items.filter((x) => x !== r);
                    if (!next.length) next.push(request("Requests"));
                    set({ items: next, changed: true });
                    select(next[0]);
                  } else if (!name) return;
                  else if (modal === "New collection") add(name);
                  else if (modal === "Rename request") change({ name });
                  else {
                    change({ group: name });
                    expand([...expanded, name]);
                  }
                  open("");
                }}
              >
                {modal === "Delete request" ? (
                  r.name
                ) : (
                  <input
                    autoFocus
                    name="name"
                    list="groups"
                    placeholder="Name"
                    defaultValue={modal === "Rename request" ? r.name : ""}
                  />
                )}
                <datalist id="groups">
                  {groups.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </datalist>
                <Button type="submit" className="primary">
                  {modal}
                </Button>
              </form>
            )}
            <Dialog.Close className="dialog-close">Esc</Dialog.Close>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
      {message && (
        <button className="toast" onClick={() => notify("")}>
          {message}
        </button>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={new QueryClient()}>
    <App />
  </QueryClientProvider>,
);
