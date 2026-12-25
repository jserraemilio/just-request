import { overlays } from "./overlays";
import { useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { Dialog } from "@base-ui/react/dialog";
import {
  Box,
  Check,
  ChevronDown,
  Plus,
  Trash2,
  X,
  Layers,
  Pencil,
} from "lucide-react";
import { type Bindings, type Variable, variableName } from "../variables";
import {
  VariableTable,
  draftVariable,
  type DraftVariable,
} from "./VariableTable";
import { Button } from "./button";
import "./variables.css";

import { ContextMenu } from "@base-ui/react/context-menu";
import { EnvironmentColor, environmentColor } from "./EnvironmentColor";
import { InlineRename } from "./InlineRename";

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
          <i data-active="false" />
          <span className="truncate">No environment</span>
        </button>
      ) : (
        <Menu.Root>
          <Menu.Trigger
            aria-label={"Environment: " + active.name}
            title={active.name}
          >
            <i
              data-active={!!active.id}
              style={{ background: envColor(active) }}
            />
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
  return rows.map(({ name, value }) => ({ name, value }));
}
export function VariablesDialog({
  bindings,
  active,
  close,
  apply,
}: {
  bindings?: Bindings;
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
  const [selected, select] = useState(active);
  const [editing, edit] = useState("");
  const current = envs.some((e) => e.id === active) ? active : "";
  const [reveal, toggle] = useState(false);

  const [error, warn] = useState("");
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
    warn("");
    if (env) patch({ variables });
    else setShared(variables);
  }
  function choose(id: string) {
    select(id);

    warn("");
  }
  function add() {
    const id = crypto.randomUUID();
    setEnvs((list) => [...list, { id, name: "", color: null, variables: [] }]);
    edit(id);
    choose(id);
  }
  function submit() {
    const names = new Set<string>();
    for (const scope of [
      { id: "", name: "Project", variables: shared },
      ...envs,
    ]) {
      const name = scope.name.trim().toLowerCase();
      let problem = "";
      if (scope.id && (!name || names.has(name)))
        problem = "Enter a unique environment name.";
      if (scope.id) names.add(name);
      const keys = new Set<string>();
      for (const row of scope.variables) {
        if (!variableName.test(row.name))
          problem =
            "Start names with a letter or _. Use letters, digits, _, - or .";
        if (keys.has(row.name))
          problem = "Each variable name must be unique within its scope.";
        keys.add(row.name);
      }
      if (problem) {
        choose(scope.id);
        warn(problem);
        return;
      }
    }
    apply(
      {
        variables: serialize(shared),
        environments: envs.map((e) => ({
          ...e,
          variables: serialize(e.variables),
          name: e.name.trim(),
        })),
      },
      current,
    );
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal container={overlays}>
        <Dialog.Backdrop className="backdrop" />
        <Dialog.Popup className="app-dialog variables-dialog">
          <Dialog.Title>
            <Box />
            Manage Environments
          </Dialog.Title>
          <Dialog.Close className="dialog-close" aria-label="Close">
            <X />
          </Dialog.Close>
          <div className="variables-main">
            <div className="scopes">
              <button aria-pressed={!env} onClick={() => choose("")}>
                <Layers />
                Project
              </button>
              <div>
                Environments
                <button
                  title="New environment"
                  aria-label="New environment"
                  onClick={add}
                >
                  <Plus />
                </button>
              </div>
              {envs.map((e) =>
                editing === e.id ? (
                  <span key={e.id} className="editing-name">
                    <InlineRename
                      name={e.name}
                      label="Environment"
                      finish={(name) => {
                        edit("");
                        if (name)
                          setEnvs((list) =>
                            list.map((item) =>
                              item.id === e.id ? { ...item, name } : item,
                            ),
                          );
                        else if (!e.name) {
                          setEnvs((list) =>
                            list.filter((item) => item.id !== e.id),
                          );
                          choose("");
                        }
                        warn("");
                      }}
                    />
                  </span>
                ) : (
                  <ContextMenu.Root key={e.id}>
                    <ContextMenu.Trigger
                      render={<button />}
                      aria-pressed={e.id === selected}
                      onClick={() => choose(e.id)}
                    >
                      <i
                        className="env-dot"
                        style={{ background: envColor(e) }}
                      />
                      <span className="truncate">{e.name}</span>
                      {current === e.id && (
                        <Check className="ml-auto" aria-label="Active" />
                      )}
                    </ContextMenu.Trigger>
                    <ContextMenu.Portal container={overlays}>
                      <ContextMenu.Positioner className="z-50">
                        <ContextMenu.Popup
                          className="action-menu"
                          finalFocus={false}
                        >
                          <ContextMenu.Item onClick={() => edit(e.id)}>
                            <Pencil />
                            Rename
                          </ContextMenu.Item>
                          <ContextMenu.Item
                            className="destructive"
                            onClick={() => {
                              setEnvs((list) =>
                                list.filter((item) => item.id !== e.id),
                              );
                              if (selected === e.id) choose("");
                            }}
                          >
                            <Trash2 />
                            Delete
                          </ContextMenu.Item>
                        </ContextMenu.Popup>
                      </ContextMenu.Positioner>
                    </ContextMenu.Portal>
                  </ContextMenu.Root>
                ),
              )}
              {!envs.length && (
                <button onClick={add}>
                  <Plus />
                  Add environment
                </button>
              )}
            </div>
            <div className="variables-content" key={selected}>
              {env && (
                <EnvironmentColor
                  key={env.id}
                  color={env.color}
                  change={(color) => patch({ color })}
                />
              )}
              <h3>{env ? "Variables" : "Project variables"}</h3>
              <Dialog.Description>
                {env
                  ? "Values here override project variables with the same name."
                  : "Available in every environment. Type {{ to insert a variable."}
              </Dialog.Description>
              <VariableTable
                key={selected}
                rows={rows}
                update={update}
                reveal={reveal}
                toggle={toggle}
              />
              {inherited.length > 0 && (
                <>
                  <h4>Inherited from project</h4>
                  {inherited.map((v, i) => (
                    <div key={i} className="inherited">
                      <code className="truncate">{v.name}</code>
                      <button
                        onClick={() =>
                          update([
                            ...rows,
                            draftVariable({ name: v.name, value: "" }),
                          ])
                        }
                      >
                        Override
                      </button>
                    </div>
                  ))}
                </>
              )}
              {error && <p role="alert">{error}</p>}
            </div>
          </div>
          <div className="dialog-actions">
            <span>Stored as plain text with the project</span>
            <Dialog.Close>Cancel</Dialog.Close>
            <Button className="primary" onClick={submit}>
              Apply
            </Button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
