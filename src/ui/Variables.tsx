import { currentCredentials } from "./VariableValue";
import { overlays } from "./overlays";
import { useState, useLayoutEffect, useRef } from "react";
import { useImperativeHandle, type Ref } from "react";
import {
  positionOf,
  restoreEnvironment,
  restoreVariable,
  type BindingDeletion,
} from "../deletion";
import { ContextMenu } from "@base-ui/react/context-menu";
import { Menu } from "@base-ui/react/menu";
import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Dialog } from "@base-ui/react/dialog";
import { Box, Check, ChevronDown, Plus, X, Layers } from "lucide-react";
import { type Bindings, type Variable, variableName } from "../variables";
import {
  VariableTable,
  draftVariable,
  type DraftVariable,
} from "./VariableTable";

import "./variables.css";

import { EnvironmentColor, environmentColor } from "./EnvironmentColor";
import { EnvironmentList, type DraftEnvironment } from "./EnvironmentList";

function envColor(env: { id: string; name: string; color?: string | null }) {
  return (env.id && environmentColor(env)) || "var(--muted)";
}
export function EnvironmentPicker({
  bindings,
  id,
  select,
  manage,
  shortcut,
  dirty,
}: {
  bindings?: Bindings;
  id: string;
  select: (id: string) => void;
  manage: () => void;
  shortcut: boolean;
  dirty: boolean;
}) {
  const options = [
    { id: "", name: "No environment" },
    ...(bindings?.environments ?? []),
  ];
  const active = options.find((e) => e.id === id) ?? options[0];
  return (
    <div className="env-picker">
      {shortcut && (
        <button
          aria-label="Manage Environments"
          title={
            dirty
              ? "Manage Environments (unsaved changes)"
              : "Manage Environments"
          }
          onClick={manage}
        >
          <Box />
          {dirty && <i />}
        </button>
      )}
      {options.length === 1 ? (
        <button
          aria-haspopup="dialog"
          aria-label="Environment: No environment"
          title="Manage Environments"
          onClick={manage}
        >
          <Box className="compact-environment" />
          <span className="truncate">No environment</span>
        </button>
      ) : (
        <Menu.Root>
          <Menu.Trigger
            aria-label={"Environment: " + active.name}
            title={active.name}
          >
            {active.id && (
              <i data-active="true" style={{ background: envColor(active) }} />
            )}
            <span className="truncate">{active.name}</span>
            <ChevronDown />
          </Menu.Trigger>
          <Menu.Portal container={overlays}>
            <Menu.Positioner align="end" sideOffset={6} className="z-50">
              <Menu.Popup className="action-menu env-menu">
                {options.map((e) => (
                  <Menu.Item key={e.id} onClick={() => select(e.id)}>
                    <i
                      className="env-dot"
                      data-active={!!e.id}
                      style={{ background: envColor(e) }}
                    />
                    <span className="truncate flex-1">{e.name}</span>
                    {e.id === active.id && <Check />}
                  </Menu.Item>
                ))}
                <Menu.Separator />
                <Menu.Item onClick={manage}>
                  <Box />
                  Manage Environments
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      )}
    </div>
  );
}

function serialize(rows: DraftVariable[]): Variable[] {
  return rows.map(({ name, value, secret }) => ({
    name,
    value,
    ...(secret ? { secret: true } : {}),
  }));
}
export function VariablesDialog({
  targetName,
  restoreRef,
  deleted,
  bindings,
  active,
  close,
  apply,
}: {
  bindings?: Bindings;
  targetName?: string;
  restoreRef: Ref<(d: BindingDeletion) => boolean>;
  deleted: (d: BindingDeletion) => void;
  active: string;
  close: () => void;
  apply: (data: Bindings, id: string) => void;
}) {
  const [shared, setShared] = useState(
    () => bindings?.variables.map(draftVariable) ?? [],
  );
  const [envs, setEnvs] = useState(
    () =>
      bindings?.environments.map((env) => ({
        ...env,
        color: environmentColor(env),
        variables: env.variables.map(draftVariable),
      })) ?? [],
  );
  const scopes = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [selected, select] = useState(() => {
    const local = envs.find((e) => e.id === active);
    if (
      targetName &&
      !local?.variables.some((v) => v.name === targetName) &&
      shared.some((v) => v.name === targetName)
    )
      return "";
    return local?.id ?? "";
  });
  const [initialTarget, setInitialTarget] = useState(targetName);
  const [creating, setCreating] = useState("");
  const [deleting, setDeleting] = useState<DraftEnvironment | null>(null);
  const [editing, edit] = useState("");
  const current = envs.some((e) => e.id === active) ? active : "";
  const [reveal, toggle] = useState(true);
  const [credentials] = useState(currentCredentials);

  const env = envs.find((e) => e.id === selected);
  const rows = env?.variables ?? shared;
  const inherited = env
    ? shared.filter((v) => v.name && !rows.some((r) => r.name === v.name))
    : [];
  function patch(data: Partial<(typeof envs)[number]>) {
    setEnvs((list) =>
      list.map((e) => (e.id === selected ? { ...e, ...data } : e)),
    );
  }
  function update(variables: DraftVariable[]) {
    if (env) patch({ variables });
    else setShared(variables);
  }
  // Merge into the live editor without replacing unrelated, partially typed rows.
  useImperativeHandle(restoreRef, () => (d) => {
    if (d.kind === "environment") {
      const restored = {
        ...d.item,
        color: environmentColor(d.item),
        variables: d.item.variables.map(draftVariable),
      };
      setEnvs((list) => restoreEnvironment(list, restored, d.position));
      return true;
    }
    const item = draftVariable(d.item);
    if (!d.scope) setShared((list) => restoreVariable(list, item, d.position));
    else {
      if (!envs.some((e) => e.id === d.scope)) return false;
      setEnvs((list) =>
        list.map((e) =>
          e.id === d.scope
            ? {
                ...e,
                variables: restoreVariable(e.variables, item, d.position),
              }
            : e,
        ),
      );
    }
    return true;
  });
  function removeVariable(row: DraftVariable) {
    update(rows.filter((v) => v !== row));
    if (variableName.test(row.name))
      deleted({
        kind: "variable",
        scope: selected,
        item: serialize([row])[0],
        position: positionOf(rows, row, (v) => v.name),
      });
  }
  function choose(id: string) {
    setCreating("");
    select(id);
  }
  function uniqueName(base: string) {
    const names = new Set(envs.map((e) => e.name.toLowerCase()));
    let name = base;
    for (let i = 2; names.has(name.toLowerCase()); i++) name = base + " " + i;
    return name;
  }
  function add() {
    const id = crypto.randomUUID();
    setEnvs((list) => [...list, { id, name: "", color: null, variables: [] }]);
    edit(id);
    choose(id);
    setCreating(id);
  }
  function remove(item: DraftEnvironment) {
    setEnvs((list) => list.filter((e) => e.id !== item.id));
    if (item.id === selected) choose("");
  }
  function finish(item: DraftEnvironment, name?: string) {
    if (
      name &&
      envs.some(
        (e) => e.id !== item.id && e.name.toLowerCase() === name.toLowerCase(),
      )
    )
      throw Error("Enter a unique environment name.");
    edit("");
    if (!name) {
      if (!item.name) remove(item);
      return;
    }
    setEnvs((list) => list.map((e) => (e.id === item.id ? { ...e, name } : e)));
  }
  function duplicate(item: DraftEnvironment) {
    const name = uniqueName(item.name + " copy");
    const copy = {
      ...item,
      id: crypto.randomUUID(),
      name,
      variables: item.variables.map(draftVariable),
    };
    setEnvs((list) => {
      const next = list.slice();
      next.splice(list.findIndex((e) => e.id === item.id) + 1, 0, copy);
      return next;
    });
    choose(copy.id);
    edit(copy.id);
  }
  const invalidScopes = [{ id: "", variables: shared }, ...envs].filter(
    (scope) =>
      scope.variables.some((v) => !variableName.test(v.name)) ||
      new Set(scope.variables.map((v) => v.name)).size !==
        scope.variables.length,
  );
  const invalid =
    invalidScopes.find((s) => s.id === selected) ?? invalidScopes[0];
  const error = invalid?.variables.some((v) => !variableName.test(v.name))
    ? "Use a variable name starting with a letter or _. Only letters, digits, _, - and . are allowed."
    : "Variable names must be unique within this scope.";
  const previous = useRef({ shared, envs });
  useLayoutEffect(() => {
    if (previous.current.shared === shared && previous.current.envs === envs)
      return;
    previous.current = { shared, envs };
    // Keep the last valid rows for a scope while its variable name is incomplete.
    const validRows = (id: string, rows: DraftVariable[]) => {
      if (!invalidScopes.some((scope) => scope.id === id))
        return serialize(rows);
      return (
        (id
          ? bindings?.environments.find((e) => e.id === id)?.variables
          : bindings?.variables) ?? []
      );
    };
    apply(
      {
        variables: validRows("", shared),
        environments: envs
          .filter((e) => e.name)
          .map((e) => ({ ...e, variables: validRows(e.id, e.variables) })),
      },
      current,
    );
  }, [shared, envs, current, invalidScopes, bindings, apply]);
  return (
    <Dialog.Root
      open
      onOpenChange={(v, details) => {
        if (v) return;
        const target = details.event.target;
        if (
          target instanceof Element &&
          target.closest("[data-sonner-toast]")
        ) {
          details.cancel();
          return;
        }
        if (invalid) {
          choose(invalid.id);
          return;
        }
        close();
      }}
    >
      <Dialog.Portal container={overlays}>
        <Dialog.Backdrop className="backdrop" />
        <Dialog.Popup
          className="app-dialog variables-dialog"
          initialFocus={() => {
            const row = scopes.current?.querySelector<HTMLButtonElement>(
              'button[aria-pressed="true"]',
            );
            row?.scrollIntoView({ block: "nearest", inline: "nearest" });
            if (initialTarget) {
              const fields =
                content.current?.querySelectorAll<HTMLInputElement>(
                  ".variable-row > input",
                );
              const name = Array.from(fields ?? []).find(
                (field) => field.value === initialTarget,
              );
              const target = name?.parentElement;
              const value = target?.querySelector<HTMLInputElement>(
                ".variable-value input",
              );
              setInitialTarget(undefined);
              if (value && target) {
                target.scrollIntoView({ block: "center", inline: "nearest" });
                target.animate(
                  {
                    backgroundColor: [
                      "var(--tint)",
                      "var(--tint)",
                      "var(--raised)",
                    ],
                  },
                  {
                    duration: matchMedia("(prefers-reduced-motion: reduce)")
                      .matches
                      ? 450
                      : 1300,
                  },
                );
                return value;
              }
            }
            return row;
          }}
        >
          <Dialog.Title>
            <Box />
            Manage Environments
          </Dialog.Title>
          <Dialog.Close className="dialog-close" aria-label="Close">
            <X />
          </Dialog.Close>
          <div className="variables-main">
            <ContextMenu.Root>
              <ContextMenu.Trigger
                ref={scopes}
                className="scopes"
                onContextMenu={(event) => {
                  if (
                    event.target instanceof Element &&
                    event.target.closest(
                      "button, input, .scope-row, .scope-heading",
                    )
                  )
                    event.preventBaseUIHandler();
                }}
              >
                <button aria-pressed={!env} onClick={() => choose("")}>
                  <Layers />
                  Global Variables
                </button>
                <div className="scope-heading">
                  Environments
                  {envs.length > 0 && (
                    <button
                      title="New environment"
                      aria-label="New environment"
                      onClick={add}
                    >
                      <Plus />
                    </button>
                  )}
                </div>
                <EnvironmentList
                  suggestedName={editing ? uniqueName("New environment") : ""}
                  items={envs}
                  reorder={setEnvs}
                  selected={selected}
                  active={current}
                  editing={editing}
                  choose={choose}
                  edit={edit}
                  finish={finish}
                  duplicate={duplicate}
                  remove={setDeleting}
                  openColor={() => setCreating("")}
                  changeColor={(id, color) =>
                    setEnvs((list) =>
                      list.map((e) => (e.id === id ? { ...e, color } : e)),
                    )
                  }
                />
                {!envs.length && (
                  <button onClick={add}>
                    <Plus />
                    New environment
                  </button>
                )}
              </ContextMenu.Trigger>
              <ContextMenu.Portal container={overlays}>
                <ContextMenu.Positioner className="z-50" sideOffset={3}>
                  <ContextMenu.Popup className="action-menu" finalFocus={false}>
                    <ContextMenu.Item onClick={add}>
                      <Plus />
                      New environment
                    </ContextMenu.Item>
                  </ContextMenu.Popup>
                </ContextMenu.Positioner>
              </ContextMenu.Portal>
            </ContextMenu.Root>
            <div ref={content} className="variables-content" key={selected}>
              {env && creating === env.id && (
                <EnvironmentColor
                  key={env.id}
                  color={env.color}
                  change={(color) => patch({ color })}
                />
              )}
              <h3>{env ? "Variables" : "Global Variables"}</h3>
              <Dialog.Description>
                {env
                  ? "Values here override project variables with the same name."
                  : "Shared by all environments in this project. Type {{ to insert a variable."}
              </Dialog.Description>
              {invalid?.id === selected && <p role="alert">{error}</p>}
              <VariableTable
                key={selected}
                initialTarget={initialTarget}
                rows={rows}
                update={update}
                remove={removeVariable}
                reveal={reveal}
                credentials={credentials}
                toggle={toggle}
              />
              {inherited.length > 0 && (
                <>
                  <h4>Inherited from Global Variables</h4>
                  {inherited.map((v, i) => (
                    <div key={i} className="inherited">
                      <code className="truncate">{v.name}</code>
                      <button
                        onClick={() =>
                          update([
                            ...rows,
                            draftVariable({
                              name: v.name,
                              value: "",
                              secret: v.secret,
                            }),
                          ])
                        }
                      >
                        Override
                      </button>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
          {deleting && (
            <AlertDialog.Root
              open
              onOpenChange={(open) => {
                if (!open) setDeleting(null);
              }}
            >
              <AlertDialog.Portal container={overlays}>
                <AlertDialog.Backdrop
                  forceRender
                  className="backdrop env-confirm-backdrop"
                />
                <AlertDialog.Popup className="app-dialog danger env-confirm">
                  <AlertDialog.Title>Delete environment?</AlertDialog.Title>
                  <AlertDialog.Description>
                    This will delete <b>{deleting.name}</b> and its variables.
                  </AlertDialog.Description>
                  <div className="dialog-actions">
                    <AlertDialog.Close>Cancel</AlertDialog.Close>
                    <AlertDialog.Close
                      className="primary"
                      onClick={() => {
                        remove(deleting);
                        deleted({
                          kind: "environment",
                          item: {
                            ...deleting,
                            variables: invalidScopes.some(
                              (s) => s.id === deleting.id,
                            )
                              ? (bindings?.environments.find(
                                  (e) => e.id === deleting.id,
                                )?.variables ?? [])
                              : serialize(deleting.variables),
                          },
                          active: deleting.id === current,
                          position: positionOf(envs, deleting, (e) => e.id),
                        });
                      }}
                    >
                      Delete
                    </AlertDialog.Close>
                  </div>
                </AlertDialog.Popup>
              </AlertDialog.Portal>
            </AlertDialog.Root>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
